import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { StaffPlayersService } from '../../../../core/admin/staff-players.service';
import { SessionService } from '../../../../core/auth/session.service';
import { Subscription } from 'rxjs';
import { API_URL } from '../../../../core/config/api';
import { DemoPlayer, PlayerAccountStatus, PlayerWhitelistStatus } from '../../../../core/data/demo-store';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { sendOnce } from '../../../../core/ui/send-once';

type PlayerSortKey = 'name' | 'registeredAt' | 'lastActivity';

// GET /players/:id/history as the backend sends it: at most 50 entries per section, newest first.
// "total" is the true number. A section is null when your role may not see it.
export interface HistorySection<T> { items: T[]; total: number; hasMore: boolean; }
export interface HistoryApplication { id: string; status: 'pending' | 'approved' | 'rejected'; characterName: string; createdAt: string; reviewedAt: string | null; reviewer: string | null; }
export interface HistoryBan { id: string; reason: string; type: 'temporary' | 'permanent'; status: 'active' | 'lifted' | 'expired'; startsAt: string; expiresAt: string | null; liftedAt: string | null; }
export interface HistoryAuditEvent { id: string; action: string; isSystem: boolean; actorName: string | null; createdAt: string; }
export interface PlayerHistory { applications: HistorySection<HistoryApplication> | null; bans: HistorySection<HistoryBan> | null; audit: HistorySection<HistoryAuditEvent> | null; }
export type HistoryState = 'idle' | 'loading' | 'error' | 'loaded';

export function filterDemoPlayers(
  players: DemoPlayer[],
  query: string,
  whitelist: 'all' | PlayerWhitelistStatus,
  status: 'all' | PlayerAccountStatus,
  role: string,
  sort: { key: PlayerSortKey; direction: 'asc' | 'desc' }
): DemoPlayer[] {
  const normalizedQuery = query.trim().toLowerCase();
  return players
    .filter(player => (!normalizedQuery || `${player.name} ${player.discord}`.toLowerCase().includes(normalizedQuery))
      && (whitelist === 'all' || player.whitelistStatus === whitelist)
      && (status === 'all' || player.accountStatus === status)
      && (role === 'all' || player.role === role))
    .sort((left, right) => {
      const comparison = left[sort.key].localeCompare(right[sort.key]);
      return sort.direction === 'asc' ? comparison : -comparison;
    });
}

// Player management (/admin/players). Moved out of PortalPage; same requests, same template and styles.
// canChangeRole only hides the role form: the backend checks the permission (and refuses your own account) on every change.
@Component({
  selector: 'nr-players-page',
  standalone: true,
  imports: [],
  // Its own StaffPlayersService, so the list starts empty on every visit and loads here (as before).
  providers: [StaffPlayersService],
  templateUrl: './players-page.html',
  styleUrl: './players-page.scss'
})
export class PlayersPage {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);
  private readonly staffPlayers = inject(StaffPlayersService);
  readonly session = inject(SessionService);

  readonly playerSearch = signal('');
  // True while a write (save, delete, decision) is in flight: a second click sends nothing.
  readonly sending = signal(false);
  readonly playerWhitelistFilter = signal<'all' | PlayerWhitelistStatus>('all');
  readonly playerStatusFilter = signal<'all' | PlayerAccountStatus>('all');
  readonly playerRoleFilter = signal('all');
  readonly playerSort = signal<{ key: PlayerSortKey; direction: 'asc' | 'desc' }>({ key: 'name', direction: 'asc' });
  readonly playerPage = signal(1);
  readonly playerPageSize = 5;
  readonly playerLoading = signal(false);
  readonly selectedPlayer = signal<DemoPlayer | null>(null);
  readonly realPlayers = this.staffPlayers.players;
  readonly assignableRoles = ['Admin', 'Supervisor', 'Moderator', 'Whitelisted Citizen', 'Citizen'];
  readonly roleChoice = signal('');
  readonly isOwner = computed(() => this.session.user()?.role === 'Owner');
  // The open profile's history: one signal for the answer, one for where the request stands.
  readonly history = signal<PlayerHistory | null>(null);
  readonly historyState = signal<HistoryState>('idle');
  // The active ban, else the newest one. Null when there is none (or bans are hidden from this role).
  readonly currentBan = computed(() => {
    const bans = this.history()?.bans?.items ?? [];
    return bans.find(ban => ban.status === 'active') ?? bans[0] ?? null;
  });
  // The history request in flight, so opening another player (or closing) can cancel it.
  private historyRequest: Subscription | null = null;

  readonly playerRoles = computed(() => [...new Set(this.realPlayers().map(player => player.role))]);
  readonly filteredPlayers = computed(() => {
    return filterDemoPlayers(this.realPlayers(), this.playerSearch(), this.playerWhitelistFilter(), this.playerStatusFilter(), this.playerRoleFilter(), this.playerSort());
  });
  readonly pagedPlayers = computed(() => {
    const start = (this.playerPage() - 1) * this.playerPageSize;
    return this.filteredPlayers().slice(start, start + this.playerPageSize);
  });
  readonly playerPageCount = computed(() => Math.max(1, Math.ceil(this.filteredPlayers().length / this.playerPageSize)));

  constructor() {
    this.staffPlayers.load();
    inject(DestroyRef).onDestroy(() => this.historyRequest?.unsubscribe());
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  setPlayerSearch(value: string): void { this.playerSearch.set(value); this.playerPage.set(1); }
  setPlayerWhitelistFilter(value: string): void { this.playerWhitelistFilter.set(value as 'all' | PlayerWhitelistStatus); this.playerPage.set(1); }
  setPlayerStatusFilter(value: string): void { this.playerStatusFilter.set(value as 'all' | PlayerAccountStatus); this.playerPage.set(1); }
  setPlayerRoleFilter(value: string): void { this.playerRoleFilter.set(value); this.playerPage.set(1); }
  setPlayerSort(key: PlayerSortKey): void {
    const current = this.playerSort();
    this.playerSort.set({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' });
  }
  setPlayerPage(page: number): void { this.playerPage.set(Math.min(Math.max(page, 1), this.playerPageCount())); }
  openPlayerDetails(player: DemoPlayer): void { this.roleChoice.set(''); this.selectedPlayer.set(player); this.loadHistory(player.id); }
  closePlayerDetails(): void { this.cancelHistory(); this.selectedPlayer.set(null); }
  retryHistory(): void { const player = this.selectedPlayer(); if (player) this.loadHistory(player.id); }
  // The total of a section, or "Not available for your role" when the server sent it as null.
  sectionTotal(section: HistorySection<unknown> | null | undefined): string {
    return section ? String(section.total) : this.tr('Not available for your role', 'غير متاح لدورك');
  }

  // Loads the history once per opened profile. The previous request is cancelled first, and an answer
  // for a player who is no longer open is ignored, so player A's history never appears on player B.
  private loadHistory(playerId: string): void {
    this.cancelHistory();
    this.historyState.set('loading');
    this.historyRequest = this.http
      .get<{ history: PlayerHistory }>(`${API_URL}/players/${playerId}/history`, { withCredentials: true })
      .subscribe({
        next: response => {
          if (this.selectedPlayer()?.id !== playerId) return;
          this.history.set(response.history);
          this.historyState.set('loaded');
        },
        error: () => {
          if (this.selectedPlayer()?.id !== playerId) return;
          this.historyState.set('error');
        }
      });
  }
  private cancelHistory(): void {
    this.historyRequest?.unsubscribe();
    this.historyRequest = null;
    this.history.set(null);
    this.historyState.set('idle');
  }
  canChangeRole(player: DemoPlayer): boolean {
    return this.isOwner() && player.role !== 'Owner' && player.id !== this.session.user()?.id;
  }

  changePlayerRole(player: DemoPlayer): void {
    if (this.sending()) return; // a write from this page is still in flight
    const role = this.roleChoice();
    if (!this.canChangeRole(player) || !role || role === player.role) return;

    this.modal.open({
      title: 'Change role',
      message: `Change ${player.name}'s role from ${player.role} to ${role}?`,
      tone: 'warning',
      confirmLabel: 'Change role',
      onConfirm: () => sendOnce(this.sending, () => this.http.patch(`${API_URL}/players/${player.id}/role`, { role }, { withCredentials: true }), {
        next: () => {
          this.closePlayerDetails();
          this.roleChoice.set('');
          this.staffPlayers.load();
          this.modal.open({ title: 'Role changed', message: `${player.name} is now ${role}.`, tone: 'success' });
        },
        error: (error: HttpErrorResponse) => this.modal.open({ title: 'Role not changed', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
      })
    });
  }
}
