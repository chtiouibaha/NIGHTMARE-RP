import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { sendOnce } from '../../../../core/ui/send-once';

// GET /tickets/mine and GET /tickets/mine/:id as the backend sends them: your own tickets only.
// A message only says whether it came from staff, never who: the page shows "Staff".
export type TicketCategory = 'general' | 'player_report' | 'bug' | 'technical' | 'other';
export type TicketStatus = 'open' | 'answered' | 'closed';
export interface TicketSummary { id: string; reference: string; subject: string; category: TicketCategory; status: TicketStatus; messageCount: number; createdAt: string; lastMessageAt: string; closedAt: string | null; }
export interface TicketMessage { id: string; fromStaff: boolean; body: string; createdAt: string; }
export interface TicketDetail extends TicketSummary { messages: TicketMessage[]; }

// The same limits as the server (backend/src/models/Ticket.ts). The server checks them again.
export const TICKET_FORM_LIMITS = { subjectMin: 3, subjectMax: 120, firstMessageMin: 20, messageMax: 2000 } as const;
export const TICKET_CATEGORIES: readonly TicketCategory[] = ['general', 'player_report', 'bug', 'technical', 'other'];

type LoadState = 'idle' | 'loading' | 'loaded' | 'error';
const TICKETS = `${API_URL}/tickets/mine`;

// Player support tickets (/tickets). Real data only; the backend decides access and checks every limit.
// No polling: the Refresh button reloads the list and the open ticket.
@Component({
  selector: 'nr-tickets-page',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './tickets-page.html',
  styleUrl: './tickets-page.scss'
})
export class TicketsPage {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);

  readonly limits = TICKET_FORM_LIMITS;
  readonly categories = TICKET_CATEGORIES;

  // The list: 20 per page from the server, "Load more" adds the next page.
  readonly tickets = signal<TicketSummary[]>([]);
  readonly listState = signal<LoadState>('loading');
  readonly page = signal(1);
  readonly hasMore = signal(false);
  readonly loadingMore = signal(false);
  readonly moreError = signal(false);

  // The open ticket.
  readonly selectedId = signal<string | null>(null);
  readonly detail = signal<TicketDetail | null>(null);
  readonly detailState = signal<LoadState>('idle');
  readonly detailError = signal<string | null>(null);

  // The new-ticket form.
  readonly composerOpen = signal(false);
  readonly subject = signal('');
  readonly category = signal<TicketCategory>('general');
  readonly message = signal('');
  readonly createTried = signal(false);
  readonly createError = signal<string | null>(null);

  // The reply box and Close.
  readonly reply = signal('');
  readonly replyTried = signal(false);
  readonly actionError = signal<string | null>(null);

  // True while a write (create, reply, close) is in flight: a second click sends nothing.
  readonly sending = signal(false);

  readonly subjectValid = computed(() => { const length = this.subject().trim().length; return length >= this.limits.subjectMin && length <= this.limits.subjectMax; });
  readonly messageValid = computed(() => { const length = this.message().trim().length; return length >= this.limits.firstMessageMin && length <= this.limits.messageMax; });
  readonly replyValid = computed(() => { const length = this.reply().trim().length; return length >= 1 && length <= this.limits.messageMax; });

  // The requests in flight, so a newer one (or leaving the page) cancels them.
  private listRequest: Subscription | null = null;
  private detailRequest: Subscription | null = null;
  // Each load gets a number: an answer for an older load is ignored (switching tickets, Refresh).
  private listLoad = 0;
  private detailLoad = 0;

  constructor() {
    this.loadList();
    inject(DestroyRef).onDestroy(() => { this.listRequest?.unsubscribe(); this.detailRequest?.unsubscribe(); });
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  categoryLabel(category: TicketCategory): string {
    switch (category) {
      case 'general': return this.tr('General', 'عام');
      case 'player_report': return this.tr('Player report', 'بلاغ عن لاعب');
      case 'bug': return this.tr('Bug report', 'بلاغ عن خلل');
      case 'technical': return this.tr('Technical support', 'دعم تقني');
      default: return this.tr('Other', 'أخرى');
    }
  }

  statusLabel(status: TicketStatus): string {
    if (status === 'open') return this.tr('Open', 'مفتوحة');
    if (status === 'answered') return this.tr('Answered', 'تمت الإجابة');
    return this.tr('Closed', 'مغلقة');
  }

  // ---- List ----

  // Page 1 again (first load, Retry and Refresh).
  loadList(): void {
    this.listRequest?.unsubscribe();
    const load = ++this.listLoad;
    this.listState.set('loading');
    this.loadingMore.set(false);
    this.moreError.set(false);
    this.listRequest = this.http.get<{ page: number; hasMore: boolean; tickets: TicketSummary[] }>(`${TICKETS}?page=1`, { withCredentials: true }).subscribe({
      next: response => {
        if (load !== this.listLoad) return;
        this.tickets.set(response.tickets ?? []);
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
    this.listRequest = this.http.get<{ page: number; hasMore: boolean; tickets: TicketSummary[] }>(`${TICKETS}?page=${next}`, { withCredentials: true }).subscribe({
      next: response => {
        if (load !== this.listLoad) return;
        // A ticket already shown (the list moved since page 1) is not added twice.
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
    this.composerOpen.set(false);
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
    // Keep the same ticket on screen while it reloads (Refresh, after a reply); clear it when switching.
    if (this.detail()?.id !== id) this.detail.set(null);
    this.detailState.set('loading');
    this.detailError.set(null);
    this.detailRequest = this.http.get<{ ticket: TicketDetail }>(`${TICKETS}/${encodeURIComponent(id)}`, { withCredentials: true }).subscribe({
      next: response => {
        if (load !== this.detailLoad) return;
        this.detail.set(response.ticket);
        this.detailState.set('loaded');
      },
      error: (error: HttpErrorResponse) => {
        if (load !== this.detailLoad) return;
        this.detail.set(null);
        this.detailError.set(this.serverMessage(error, this.tr('Could not load this ticket.', 'تعذر تحميل هذه التذكرة.')));
        this.detailState.set('error');
      }
    });
  }

  // ---- New ticket ----

  openComposer(): void {
    this.closeDetail();
    this.createTried.set(false);
    this.createError.set(null);
    this.composerOpen.set(true);
  }

  cancelComposer(): void {
    this.composerOpen.set(false);
    this.createError.set(null);
  }

  setSubject(value: string): void { this.subject.set(value); }
  setCategory(value: string): void { this.category.set((TICKET_CATEGORIES as readonly string[]).includes(value) ? value as TicketCategory : 'general'); }
  setMessage(value: string): void { this.message.set(value); }
  setReply(value: string): void { this.reply.set(value); }

  createTicket(): void {
    this.createTried.set(true);
    if (!this.subjectValid() || !this.messageValid()) return; // nothing is sent
    const body = { subject: this.subject().trim(), category: this.category(), message: this.message().trim() };
    this.createError.set(null);
    sendOnce(this.sending, () => this.http.post<{ id: string }>(TICKETS, body, { withCredentials: true }), {
      next: response => {
        this.subject.set('');
        this.category.set('general');
        this.message.set('');
        this.createTried.set(false);
        this.composerOpen.set(false);
        this.loadList();
        if (response?.id) this.openTicket(response.id);
      },
      error: error => this.createError.set(this.serverMessage(error, this.tr('The ticket was not sent. Try again.', 'لم تُرسل التذكرة. حاول مرة أخرى.')))
    });
  }

  // ---- Reply and Close ----

  sendReply(): void {
    const ticket = this.detail();
    this.replyTried.set(true);
    if (!ticket || ticket.status === 'closed' || !this.replyValid()) return; // nothing is sent
    const id = ticket.id;
    this.actionError.set(null);
    sendOnce(this.sending, () => this.http.post(`${TICKETS}/${encodeURIComponent(id)}/replies`, { message: this.reply().trim() }, { withCredentials: true }), {
      next: () => {
        this.reply.set('');
        this.replyTried.set(false);
        this.loadList();
        if (this.selectedId() === id) this.loadDetail(id);
      },
      error: error => this.actionError.set(this.serverMessage(error, this.tr('Your reply was not sent. Try again.', 'لم يُرسل ردك. حاول مرة أخرى.')))
    });
  }

  confirmClose(): void {
    const ticket = this.detail();
    if (!ticket || ticket.status === 'closed' || this.sending()) return;
    const id = ticket.id;
    this.modal.open({
      title: this.tr('Close ticket', 'إغلاق التذكرة'),
      message: this.tr(`Close ticket ${ticket.reference}? You will not be able to reply to it any more.`, `إغلاق التذكرة ${ticket.reference}؟ لن تتمكن من الرد عليها بعد ذلك.`),
      tone: 'warning',
      confirmLabel: this.tr('Close ticket', 'إغلاق التذكرة'),
      onConfirm: () => {
        this.actionError.set(null);
        sendOnce(this.sending, () => this.http.post(`${TICKETS}/${encodeURIComponent(id)}/close`, {}, { withCredentials: true }), {
          next: () => {
            this.loadList();
            if (this.selectedId() === id) this.loadDetail(id);
          },
          error: error => this.actionError.set(this.serverMessage(error, this.tr('The ticket was not closed. Try again.', 'لم تُغلق التذكرة. حاول مرة أخرى.')))
        });
      }
    });
  }

  // The server's own message (409 caps, 429 rate limit, 400 checks), or a fallback when there is none.
  private serverMessage(error: HttpErrorResponse, fallback: string): string {
    const message = error?.error?.message;
    return typeof message === 'string' && message.trim() ? message : fallback;
  }
}
