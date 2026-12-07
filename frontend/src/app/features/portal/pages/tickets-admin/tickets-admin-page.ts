import { Component, DestroyRef, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, Subscription } from 'rxjs';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { sendOnce } from '../../../../core/ui/send-once';
import { TICKET_CATEGORIES, TICKET_STATUSES, TicketCategory, TicketStatus, ticketCategoryLabel, ticketStatusLabel } from '../tickets/ticket-labels';

// GET /tickets/manage and GET /tickets/manage/:id as the backend sends them (Tickets:Manage).
// Lists never contain message bodies. Staff see names; players only ever see "Staff".
export interface TicketPerson { id: string; displayName: string; username: string; }
export interface StaffTicketRights { reply: boolean; changeStatus: boolean; assign: boolean; close: boolean; }
export interface StaffTicketSummary {
  id: string; reference: string; subject: string; category: TicketCategory; status: TicketStatus;
  player: TicketPerson | null; assignee: TicketPerson | null; own: boolean;
  messageCount: number; createdAt: string; lastMessageAt: string; closedAt: string | null;
}
export interface StaffTicketMessage { id: string; fromStaff: boolean; authorName: string | null; body: string; createdAt: string; }
export interface StaffTicketDetail extends StaffTicketSummary { can: StaffTicketRights; messages: StaffTicketMessage[]; }
export interface StaffTicketList { page: number; hasMore: boolean; can: StaffTicketRights; tickets: StaffTicketSummary[]; }
// GET /players (only asked when the server says you may assign). The server checks the assignee again.
interface ApiPlayer { id: string; username: string; displayName: string; role: string; accountStatus: string; }

export type AssignedFilter = 'any' | 'me' | 'unassigned';
type LoadState = 'idle' | 'loading' | 'loaded' | 'error';
const MANAGE = `${API_URL}/tickets/manage`;
const MESSAGE_MAX = 2000;
// The roles whose default permissions include Tickets:Manage and Tickets:Reply.
const ASSIGNABLE_ROLES = ['Owner', 'Supervisor', 'Moderator'];
const NO_RIGHTS: StaffTicketRights = { reply: false, changeStatus: false, assign: false, close: false };

// Staff ticket queue (/admin/tickets). Every button follows the server's can flags; the server checks again.
// No polling: the Refresh button reloads the queue and the open ticket.
@Component({
  selector: 'nr-tickets-admin-page',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './tickets-admin-page.html',
  styleUrl: './tickets-admin-page.scss'
})
export class TicketsAdminPage {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);

  readonly categories = TICKET_CATEGORIES;
  readonly statuses = TICKET_STATUSES;
  readonly messageMax = MESSAGE_MAX;

  // Filters (sent to the server; changing one reloads page 1).
  readonly statusFilter = signal<TicketStatus | ''>('');
  readonly categoryFilter = signal<TicketCategory | ''>('');
  readonly assignedFilter = signal<AssignedFilter>('any');

  // The queue: 25 per page from the server, "Load more" adds the next page.
  readonly tickets = signal<StaffTicketSummary[]>([]);
  readonly listCan = signal<StaffTicketRights>(NO_RIGHTS);
  readonly listState = signal<LoadState>('loading');
  readonly page = signal(1);
  readonly hasMore = signal(false);
  readonly loadingMore = signal(false);
  readonly moreError = signal(false);

  // The open ticket.
  readonly selectedId = signal<string | null>(null);
  readonly detail = signal<StaffTicketDetail | null>(null);
  readonly detailState = signal<LoadState>('idle');
  readonly detailError = signal<string | null>(null);

  // Actions on the open ticket.
  readonly reply = signal('');
  readonly replyTried = signal(false);
  readonly statusChoice = signal<'open' | 'answered'>('open');
  readonly assigneeChoice = signal('');
  readonly actionError = signal<string | null>(null);
  readonly staffOptions = signal<TicketPerson[]>([]);
  readonly staffState = signal<LoadState>('idle');

  // True while a write (reply, status, assign, close) is in flight: a second click sends nothing.
  readonly sending = signal(false);

  private listRequest: Subscription | null = null;
  private detailRequest: Subscription | null = null;
  private staffRequest: Subscription | null = null;
  // Each load gets a number: an answer for an older load is ignored (switching tickets, filters, Refresh).
  private listLoad = 0;
  private detailLoad = 0;

  constructor() {
    this.loadList();
    inject(DestroyRef).onDestroy(() => { this.listRequest?.unsubscribe(); this.detailRequest?.unsubscribe(); this.staffRequest?.unsubscribe(); });
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }
  private readonly t = (en: string, ar: string) => this.language.tr(en, ar);
  categoryLabel(category: TicketCategory): string { return ticketCategoryLabel(category, this.t); }
  statusLabel(status: TicketStatus): string { return ticketStatusLabel(status, this.t); }
  personName(person: TicketPerson | null): string { return person ? person.displayName : this.tr('Deleted account', 'حساب محذوف'); }

  // ---- Queue ----

  setStatusFilter(value: string): void { this.statusFilter.set((TICKET_STATUSES as readonly string[]).includes(value) ? value as TicketStatus : ''); this.loadList(); }
  setCategoryFilter(value: string): void { this.categoryFilter.set((TICKET_CATEGORIES as readonly string[]).includes(value) ? value as TicketCategory : ''); this.loadList(); }
  setAssignedFilter(value: string): void { this.assignedFilter.set(value === 'me' || value === 'unassigned' ? value : 'any'); this.loadList(); }

  private listUrl(page: number): string {
    const query = new URLSearchParams({ page: String(page) });
    if (this.statusFilter()) query.set('status', this.statusFilter());
    if (this.categoryFilter()) query.set('category', this.categoryFilter());
    query.set('assigned', this.assignedFilter());
    return `${MANAGE}?${query.toString()}`;
  }

  // Page 1 again (first load, filters, Retry, Refresh, after a write).
  loadList(): void {
    this.listRequest?.unsubscribe();
    const load = ++this.listLoad;
    this.listState.set('loading');
    this.loadingMore.set(false);
    this.moreError.set(false);
    this.listRequest = this.http.get<StaffTicketList>(this.listUrl(1), { withCredentials: true }).subscribe({
      next: response => {
        if (load !== this.listLoad) return;
        this.tickets.set(response.tickets ?? []);
        this.listCan.set(response.can ?? NO_RIGHTS);
        this.page.set(1);
        this.hasMore.set(!!response.hasMore);
        this.listState.set('loaded');
      },
      error: () => {
        if (load !== this.listLoad) return;
        this.tickets.set([]);
        this.hasMore.set(false);
        this.listState.set('error');
      }
    });
  }

  loadMore(): void {
    if (this.listState() !== 'loaded' || !this.hasMore() || this.loadingMore()) return;
    this.listRequest?.unsubscribe();
    const load = ++this.listLoad;
    const next = this.page() + 1;
    this.loadingMore.set(true);
    this.moreError.set(false);
    this.listRequest = this.http.get<StaffTicketList>(this.listUrl(next), { withCredentials: true }).subscribe({
      next: response => {
        if (load !== this.listLoad) return;
        const known = new Set(this.tickets().map(ticket => ticket.id));
        this.tickets.update(list => [...list, ...(response.tickets ?? []).filter(ticket => !known.has(ticket.id))]);
        this.page.set(next);
        this.hasMore.set(!!response.hasMore);
        this.loadingMore.set(false);
      },
      error: () => {
        if (load !== this.listLoad) return;
        this.loadingMore.set(false);
        this.moreError.set(true);
      }
    });
  }

  refresh(): void {
    this.loadList();
    const id = this.selectedId();
    if (id) this.loadDetail(id);
  }

  // ---- One ticket ----

  openTicket(id: string): void {
    this.reply.set('');
    this.replyTried.set(false);
    this.actionError.set(null);
    this.loadDetail(id);
  }

  closeDetail(): void {
    this.detailRequest?.unsubscribe();
    this.detailLoad++;
    this.selectedId.set(null);
    this.detail.set(null);
    this.detailState.set('idle');
    this.actionError.set(null);
  }

  retryDetail(): void { const id = this.selectedId(); if (id) this.loadDetail(id); }

  private loadDetail(id: string): void {
    this.detailRequest?.unsubscribe();
    const load = ++this.detailLoad;
    this.selectedId.set(id);
    if (this.detail()?.id !== id) this.detail.set(null);
    this.detailState.set('loading');
    this.detailError.set(null);
    this.detailRequest = this.http.get<{ ticket: StaffTicketDetail }>(`${MANAGE}/${encodeURIComponent(id)}`, { withCredentials: true }).subscribe({
      next: response => {
        if (load !== this.detailLoad) return;
        const ticket = response.ticket;
        this.detail.set(ticket);
        this.statusChoice.set(ticket.status === 'answered' ? 'answered' : 'open');
        this.assigneeChoice.set(ticket.assignee?.id ?? '');
        this.detailState.set('loaded');
        if (ticket.can?.assign) this.loadStaffOptions();
      },
      error: (error: HttpErrorResponse) => {
        if (load !== this.detailLoad) return;
        this.detail.set(null);
        this.detailError.set(this.serverMessage(error, this.tr('Could not load this ticket.', 'تعذر تحميل هذه التذكرة.')));
        this.detailState.set('error');
      }
    });
  }

  // Staff who can take a ticket, from GET /players (asked once, only when the server says you may assign).
  loadStaffOptions(force = false): void {
    if (!force && (this.staffState() === 'loading' || this.staffState() === 'loaded')) return;
    this.staffRequest?.unsubscribe();
    this.staffState.set('loading');
    this.staffRequest = this.http.get<{ players: ApiPlayer[] }>(`${API_URL}/players`, { withCredentials: true }).subscribe({
      next: response => {
        this.staffOptions.set((response.players ?? [])
          .filter(player => player.accountStatus === 'active' && ASSIGNABLE_ROLES.includes(player.role))
          .map(player => ({ id: player.id, displayName: player.displayName, username: player.username })));
        this.staffState.set('loaded');
      },
      error: () => this.staffState.set('error')
    });
  }

  // The author of a ticket can never take it, so they are left out of the choices.
  assignableStaff(ticket: StaffTicketDetail): TicketPerson[] {
    return this.staffOptions().filter(person => person.id !== ticket.player?.id);
  }

  setReply(value: string): void { this.reply.set(value); }
  setStatusChoice(value: string): void { this.statusChoice.set(value === 'answered' ? 'answered' : 'open'); }
  setAssigneeChoice(value: string): void { this.assigneeChoice.set(value); }
  replyValid(): boolean { const length = this.reply().trim().length; return length >= 1 && length <= MESSAGE_MAX; }

  // ---- Writes (each one only when the server's can flag allows it; the server checks again) ----

  sendReply(): void {
    const ticket = this.detail();
    this.replyTried.set(true);
    if (!ticket || !ticket.can.reply || ticket.status === 'closed' || !this.replyValid()) return;
    this.write(ticket.id, () => this.http.post(`${MANAGE}/${encodeURIComponent(ticket.id)}/replies`, { message: this.reply().trim() }, { withCredentials: true }),
      this.tr('Your reply was not sent. Try again.', 'لم يُرسل ردك. حاول مرة أخرى.'), () => { this.reply.set(''); this.replyTried.set(false); });
  }

  changeStatus(): void {
    const ticket = this.detail();
    if (!ticket || !ticket.can.changeStatus) return;
    this.write(ticket.id, () => this.http.patch(`${MANAGE}/${encodeURIComponent(ticket.id)}/status`, { status: this.statusChoice() }, { withCredentials: true }),
      this.tr('The status was not changed. Try again.', 'لم تتغير الحالة. حاول مرة أخرى.'));
  }

  assign(): void {
    const ticket = this.detail();
    if (!ticket || !ticket.can.assign) return;
    const assigneeId = this.assigneeChoice() || null;
    this.write(ticket.id, () => this.http.patch(`${MANAGE}/${encodeURIComponent(ticket.id)}/assign`, { assigneeId }, { withCredentials: true }),
      this.tr('The ticket was not assigned. Try again.', 'لم تُسند التذكرة. حاول مرة أخرى.'));
  }

  confirmClose(): void {
    const ticket = this.detail();
    if (!ticket || !ticket.can.close || ticket.status === 'closed' || this.sending()) return;
    this.modal.open({
      title: this.tr('Close ticket', 'إغلاق التذكرة'),
      message: this.tr(`Close ticket ${ticket.reference}? The player will not be able to reply to it any more.`, `إغلاق التذكرة ${ticket.reference}؟ لن يتمكن اللاعب من الرد عليها بعد ذلك.`),
      tone: 'warning',
      confirmLabel: this.tr('Close ticket', 'إغلاق التذكرة'),
      onConfirm: () => this.write(ticket.id, () => this.http.post(`${MANAGE}/${encodeURIComponent(ticket.id)}/close`, {}, { withCredentials: true }),
        this.tr('The ticket was not closed. Try again.', 'لم تُغلق التذكرة. حاول مرة أخرى.'))
    });
  }

  // One write through sendOnce; on success the queue and the ticket are loaded again.
  private write(id: string, request: () => Observable<unknown>, fallback: string, done?: () => void): void {
    this.actionError.set(null);
    sendOnce(this.sending, request, {
      next: () => {
        done?.();
        this.loadList();
        if (this.selectedId() === id) this.loadDetail(id);
      },
      error: error => this.actionError.set(this.serverMessage(error, fallback))
    });
  }

  private serverMessage(error: HttpErrorResponse, fallback: string): string {
    const message = error?.error?.message;
    return typeof message === 'string' && message.trim() ? message : fallback;
  }
}
