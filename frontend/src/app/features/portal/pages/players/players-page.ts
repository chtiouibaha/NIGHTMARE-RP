import { Component, computed, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { StaffPlayersService } from '../../../../core/admin/staff-players.service';
import { SessionService } from '../../../../core/auth/session.service';
import { API_URL } from '../../../../core/config/api';
import { DemoApplication, DemoAuditEvent, DemoBan, DemoPlayer, DemoStore, DemoUnbanRequest, PlayerAccountStatus, PlayerWhitelistStatus } from '../../../../core/data/demo-store';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { sendOnce } from '../../../../core/ui/send-once';

type PlayerSortKey = 'name' | 'registeredAt' | 'lastActivity';

export interface PlayerHistoryEntry {
  id: string;
  eventType: string;
  description: string;
  timestamp: string;
  staffMember?: string;
  outcome?: string;
}

export function aggregatePlayerHistory(player: DemoPlayer, applications: DemoApplication[], bans: DemoBan[], unbanRequests: DemoUnbanRequest[], auditEvents: DemoAuditEvent[]): PlayerHistoryEntry[] {
  const entries: PlayerHistoryEntry[] = [];
  const playerApplications = applications.filter(application => application.playerId === player.id);
  const playerBans = bans.filter(ban => ban.playerId === player.id);
  const playerUnbanRequests = unbanRequests.filter(request => request.playerId === player.id);
  const relatedAuditEvents = auditEvents.filter(event => event.targetType === 'Player' && event.targetId === player.id
    || event.targetType === 'Application' && playerApplications.some(application => application.id === event.targetId)
    || event.targetType === 'Ban' && playerBans.some(ban => ban.id === event.targetId)
    || event.targetType === 'UnbanRequest' && playerUnbanRequests.some(request => request.id === event.targetId));

  for (const application of playerApplications) {
    entries.push({ id: `${application.id}-submitted`, eventType: 'Whitelist application', description: `Application submitted by ${application.applicantName}`, timestamp: application.applicationDate, outcome: application.status });
    if (application.status !== 'Pending') entries.push({ id: `${application.id}-reviewed`, eventType: 'Whitelist review', description: `${application.decision || application.status} whitelist application`, timestamp: application.reviewDate, staffMember: application.reviewer, outcome: application.status });
  }
  for (const ban of playerBans) entries.push({ id: ban.id, eventType: 'Ban', description: ban.reason, timestamp: ban.startDate, staffMember: ban.staffMember, outcome: `${ban.type} · ${ban.status}` });
  for (const request of playerUnbanRequests) {
    entries.push({ id: `${request.id}-submitted`, eventType: 'Unban request', description: request.reason, timestamp: request.submissionDate, outcome: request.status });
    if (request.status !== 'Pending') entries.push({ id: `${request.id}-reviewed`, eventType: 'Unban decision', description: request.decisionNotes || `${request.status} unban request`, timestamp: request.reviewDate, staffMember: request.reviewer, outcome: request.status });
  }
  for (const event of relatedAuditEvents) {
    const duplicateReview = (event.targetType === 'Application' && event.actionType.startsWith('Whitelist ')) || (event.targetType === 'UnbanRequest' && event.actionType.startsWith('Unban '));
    if (!duplicateReview) entries.push({ id: event.id, eventType: event.actionType, description: event.description, timestamp: event.timestamp, staffMember: `${event.actorName} · ${event.actorRole}`, outcome: event.status });
  }
  if (!playerApplications.length) player.whitelistHistory.forEach((entry, index) => entries.push({ id: `${player.id}-whitelist-${index}`, eventType: 'Whitelist history', description: entry, timestamp: 'Unavailable' }));
  if (!playerBans.length && !playerUnbanRequests.length) player.moderationHistory.filter(entry => entry !== 'No moderation records').forEach((entry, index) => entries.push({ id: `${player.id}-moderation-${index}`, eventType: 'Moderation history', description: entry, timestamp: 'Unavailable' }));
  return entries.sort((left, right) => (Date.parse(right.timestamp) || 0) - (Date.parse(left.timestamp) || 0));
}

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
  imports: [NgIf, ReactiveFormsModule],
  // Its own StaffPlayersService, so the list starts empty on every visit and loads here (as before).
  providers: [StaffPlayersService],
  templateUrl: './players-page.html',
  styleUrl: './players-page.scss'
})
export class PlayersPage {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);
  private readonly store = inject(DemoStore);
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
  readonly playerEditMode = signal(false);
  readonly playerEditError = signal('');
  readonly realPlayers = this.staffPlayers.players;
  readonly assignableRoles = ['Admin', 'Supervisor', 'Moderator', 'Whitelisted Citizen', 'Citizen'];
  readonly roleChoice = signal('');
  readonly isOwner = computed(() => this.session.user()?.role === 'Owner');
  readonly canManagePlayers = computed(() => false);
  readonly playerForm = this.fb.group({ name: ['', [Validators.required, Validators.minLength(2)]], characterName: [''], accountStatus: ['Active' as PlayerAccountStatus, Validators.required] });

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
  openPlayerDetails(player: DemoPlayer): void { this.roleChoice.set(''); this.selectedPlayer.set(player); this.playerEditMode.set(false); this.playerEditError.set(''); }
  closePlayerDetails(): void { this.selectedPlayer.set(null); this.playerEditMode.set(false); this.playerEditError.set(''); }
  openPlayerEdit(player: DemoPlayer): void {
    if (!this.canManagePlayers()) return;
    this.selectedPlayer.set(player);
    this.playerEditError.set('');
    this.playerForm.reset({ name: player.name, characterName: player.characterName ?? '', accountStatus: player.accountStatus });
    this.playerEditMode.set(true);
  }
  closePlayerEdit(): void { this.playerEditMode.set(false); this.playerEditError.set(''); }
  savePlayer(): void {
    const player = this.selectedPlayer();
    this.playerForm.markAllAsTouched();
    if (!player || !this.canManagePlayers() || this.playerForm.invalid) return;
    const changes = this.playerForm.getRawValue();
    this.modal.open({ title: 'Save player changes', message: `Apply the changes to ${player.name}?`, tone: 'warning', confirmLabel: 'Save changes', onConfirm: () => {
      if (!this.store.updatePlayer(player.id, { name: changes.name ?? '', characterName: changes.characterName ?? '', accountStatus: changes.accountStatus as PlayerAccountStatus })) {
        this.playerEditError.set('The player changes could not be saved.');
        return;
      }
      const updated = this.store.players().find(item => item.id === player.id) ?? null;
      this.selectedPlayer.set(updated);
      this.playerEditMode.set(false);
      this.modal.open({ title: 'Player updated', message: 'The player information and audit event were saved locally.', tone: 'success' });
    } });
  }
  playerHistory(player: DemoPlayer): PlayerHistoryEntry[] { return aggregatePlayerHistory(player, this.store.applications(), this.store.bans(), this.store.unbanRequests(), this.store.getVisibleAuditEvents()); }
  playerApplications(player: DemoPlayer): number { return this.store.applications().filter(application => application.playerId === player.id).length; }
  playerBans(player: DemoPlayer): DemoBan[] { return this.store.bans().filter(ban => ban.playerId === player.id); }
  playerAuditCount(player: DemoPlayer): number { return this.store.getVisibleAuditEvents().filter(event => this.playerRelatedAuditEvent(event, player)).length; }
  playerBanStatus(player: DemoPlayer): string { const bans = this.playerBans(player); return bans.find(ban => ban.status === 'Active')?.status ?? bans[0]?.status ?? 'Unavailable'; }
  private playerRelatedAuditEvent(event: DemoAuditEvent, player: DemoPlayer): boolean {
    return event.targetType === 'Player' && event.targetId === player.id
      || event.targetType === 'Application' && this.store.applications().some(application => application.id === event.targetId && application.playerId === player.id)
      || event.targetType === 'Ban' && this.store.bans().some(ban => ban.id === event.targetId && ban.playerId === player.id)
      || event.targetType === 'UnbanRequest' && this.store.unbanRequests().some(request => request.id === event.targetId && request.playerId === player.id);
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
          this.selectedPlayer.set(null);
          this.roleChoice.set('');
          this.staffPlayers.load();
          this.modal.open({ title: 'Role changed', message: `${player.name} is now ${role}.`, tone: 'success' });
        },
        error: (error: HttpErrorResponse) => this.modal.open({ title: 'Role not changed', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
      })
    });
  }
}
