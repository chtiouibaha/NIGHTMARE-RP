import { Component, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { StaffPlayersService } from '../../../../core/admin/staff-players.service';
import { SessionService } from '../../../../core/auth/session.service';
import { API_URL } from '../../../../core/config/api';
import { DemoBan } from '../../../../core/data/demo-store';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { sendOnce } from '../../../../core/ui/send-once';

// Ban management (/admin/bans). Moved out of PortalPage; same requests, same template and styles.
// canManageBans only hides the ban form and the lift buttons: the backend checks the permission on every request.
@Component({
  selector: 'nr-bans-page',
  standalone: true,
  // Its own StaffPlayersService (the player list for the ban form), so it starts empty on every visit and loads here (as before).
  providers: [StaffPlayersService],
  templateUrl: './bans-page.html',
  styleUrl: './bans-page.scss'
})
export class BansPage {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);
  private readonly staffPlayers = inject(StaffPlayersService);
  readonly session = inject(SessionService);

  readonly realPlayers = this.staffPlayers.players;
  readonly realBans = signal<DemoBan[]>([]);
  // True while a write (save, delete, decision) is in flight: a second click sends nothing.
  readonly sending = signal(false);
  readonly banPlayerId = signal('');
  readonly banReasonText = signal('');
  readonly banTypeChoice = signal<'temporary' | 'permanent'>('temporary');
  readonly banDays = signal(7);
  readonly banSearch = signal('');
  readonly banTypeFilter = signal<'all' | DemoBan['type']>('all');
  readonly banStatusFilter = signal<'all' | DemoBan['status']>('all');
  readonly banSort = signal<{ key: 'playerName' | 'startDate' | 'expiryDate'; direction: 'asc' | 'desc' }>({ key: 'startDate', direction: 'desc' });
  readonly canManageBans = computed(() => ['Owner', 'Supervisor'].includes(this.session.user()?.role ?? ''));

  readonly filteredBans = computed(() => {
    const query = this.banSearch().trim().toLowerCase();
    const type = this.banTypeFilter();
    const status = this.banStatusFilter();
    const sort = this.banSort();
    return this.realBans().filter(ban => (!query || `${ban.playerName} ${ban.discord} ${ban.reason} ${ban.id}`.toLowerCase().includes(query)) && (type === 'all' || ban.type === type) && (status === 'all' || ban.status === status)).sort((left, right) => {
      const result = left[sort.key].localeCompare(right[sort.key]);
      return sort.direction === 'asc' ? result : -result;
    });
  });

  constructor() {
    this.loadBans();
    this.staffPlayers.load();
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  setBanSearch(value: string): void { this.banSearch.set(value); }
  setBanTypeFilter(value: string): void { this.banTypeFilter.set(value as 'all' | DemoBan['type']); }
  setBanStatusFilter(value: string): void { this.banStatusFilter.set(value as 'all' | DemoBan['status']); }
  setBanSort(key: 'playerName' | 'startDate' | 'expiryDate'): void { const current = this.banSort(); this.banSort.set({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }); }

  private loadBans(): void {
    this.http
      .get<{ bans: { id: string; playerId: string | null; username: string | null; displayName: string | null; reason: string; type: 'temporary' | 'permanent'; status: 'active' | 'lifted' | 'expired'; startsAt: string; expiresAt: string | null; staffMember: string | null }[] }>(`${API_URL}/bans`, { withCredentials: true })
      .subscribe({
        next: response => this.realBans.set(response.bans.map(item => ({
          id: item.id,
          playerId: item.playerId ?? '',
          playerName: item.displayName ?? 'Deleted account',
          discord: item.username ?? '—',
          reason: item.reason,
          type: item.type === 'temporary' ? 'Temporary' : 'Permanent',
          startDate: item.startsAt,
          expiryDate: item.expiresAt ?? 'Never',
          staffMember: item.staffMember ?? '—',
          status: item.status === 'active' ? 'Active' : item.status === 'lifted' ? 'Lifted' : 'Expired'
        }))),
        error: () => this.modal.open({ title: 'Could not load bans', message: 'Log in with Discord again and refresh the page.', tone: 'warning' })
      });
  }

  setBanPlayerId(value: string): void { this.banPlayerId.set(value); }
  setBanReasonText(value: string): void { this.banReasonText.set(value); }
  setBanTypeChoice(value: string): void { this.banTypeChoice.set(value === 'permanent' ? 'permanent' : 'temporary'); }
  setBanDays(value: string): void { this.banDays.set(Math.max(1, Math.min(365, Math.floor(Number(value)) || 1))); }

  submitBan(): void {
    if (this.sending()) return; // a write from this page is still in flight
    const playerId = this.banPlayerId();
    const reason = this.banReasonText().trim();
    if (!this.canManageBans() || !playerId || reason.length < 5) {
      this.modal.open({ title: 'Ban not created', message: 'Choose a player and write a reason of at least 5 characters.', tone: 'warning' });
      return;
    }
    const type = this.banTypeChoice();
    const player = this.realPlayers().find(item => item.id === playerId);
    const body = type === 'temporary' ? { playerId, reason, type, days: this.banDays() } : { playerId, reason, type };
    this.modal.open({
      title: 'Ban player',
      message: `Ban ${player?.name ?? 'this player'} (${type === 'temporary' ? this.banDays() + ' days' : 'permanent'})? They will be logged out and blocked from logging in.`,
      tone: 'warning',
      confirmLabel: 'Ban player',
      onConfirm: () => sendOnce(this.sending, () => this.http.post(`${API_URL}/bans`, body, { withCredentials: true }), {
        next: () => {
          this.banPlayerId.set('');
          this.banReasonText.set('');
          this.loadBans();
          this.staffPlayers.load();
          this.modal.open({ title: 'Player banned', message: `${player?.name ?? 'The player'} is banned.`, tone: 'success' });
        },
        error: (error: HttpErrorResponse) => this.modal.open({ title: 'Ban not created', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
      })
    });
  }

  liftBan(ban: DemoBan): void {
    if (this.sending()) return; // a write from this page is still in flight
    if (!this.canManageBans() || ban.status !== 'Active') return;
    this.modal.open({
      title: 'Lift ban',
      message: `Lift the ban on ${ban.playerName}? They will be able to log in again.`,
      tone: 'warning',
      confirmLabel: 'Lift ban',
      onConfirm: () => sendOnce(this.sending, () => this.http.post(`${API_URL}/bans/${ban.id}/lift`, {}, { withCredentials: true }), {
        next: () => {
          this.loadBans();
          this.staffPlayers.load();
          this.modal.open({ title: 'Ban lifted', message: `${ban.playerName} can log in again.`, tone: 'success' });
        },
        error: (error: HttpErrorResponse) => this.modal.open({ title: 'Ban not lifted', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
      })
    });
  }
}
