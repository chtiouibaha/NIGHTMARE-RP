import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoApplication, DemoAuditEvent, DemoBan, DemoPlayer, DemoUnbanRequest } from '../../../../core/data/demo-store';
import { DemoModalData, DemoModalService } from '../../../../core/ui/demo-modal.service';
import { PlayersPage, aggregatePlayerHistory, filterDemoPlayers } from './players-page';

// The two blocks below moved unchanged from portal-page.spec.ts (only the import changed).
const players: DemoPlayer[] = [
  { id: '1', name: 'Alex Morgan', discord: 'alexm#2041', citizenId: 'NR-1001', registeredAt: '12 Oct 2026', whitelistStatus: 'Whitelisted', accountStatus: 'Active', role: 'Admin', lastActivity: '24 Nov 2026', whitelistHistory: [], moderationHistory: [] },
  { id: '2', name: 'Taylor Reed', discord: 'treed#5301', citizenId: 'NR-1003', registeredAt: '10 Oct 2026', whitelistStatus: 'Whitelisted', accountStatus: 'Active', role: 'Moderator', lastActivity: '22 Nov 2026', whitelistHistory: [], moderationHistory: [] },
  { id: '3', name: 'Morgan Hayes', discord: 'mhayes#1204', citizenId: 'NR-2001', registeredAt: '08 Oct 2026', whitelistStatus: 'Not whitelisted', accountStatus: 'Pending', role: 'Citizen', lastActivity: 'No recent activity', whitelistHistory: [], moderationHistory: [] }
];

describe('player management filtering', () => {
  const sort = { key: 'name' as const, direction: 'asc' as const };

  it('searches by player name or Discord ID', () => {
    expect(filterDemoPlayers(players, 'treed#5301', 'all', 'all', 'all', sort).map(player => player.id)).toEqual(['2']);
    expect(filterDemoPlayers(players, 'morgan', 'all', 'all', 'all', sort).map(player => player.id)).toEqual(['1', '3']);
  });

  it('combines whitelist, account status, and role filters', () => {
    expect(filterDemoPlayers(players, '', 'Whitelisted', 'Active', 'Moderator', sort).map(player => player.id)).toEqual(['2']);
    expect(filterDemoPlayers(players, '', 'Not whitelisted', 'Pending', 'all', sort).map(player => player.id)).toEqual(['3']);
  });

  it('sorts in both directions', () => {
    expect(filterDemoPlayers(players, '', 'all', 'all', 'all', sort).map(player => player.name)).toEqual(['Alex Morgan', 'Morgan Hayes', 'Taylor Reed']);
    expect(filterDemoPlayers(players, '', 'all', 'all', 'all', { ...sort, direction: 'desc' }).map(player => player.name)).toEqual(['Taylor Reed', 'Morgan Hayes', 'Alex Morgan']);
  });
});

describe('player profile history aggregation', () => {
  const player: DemoPlayer = { id: 'player-1', name: 'Morgan Hayes', discord: 'mhayes#1204', discordId: 'discord-1', citizenId: 'NR-2001', registeredAt: '08 Oct 2026', whitelistStatus: 'Whitelisted', accountStatus: 'Active', role: 'Citizen', lastActivity: '03 Dec 2026', whitelistHistory: [], moderationHistory: [] };
  const application: DemoApplication = { id: 'APP-1', playerId: 'player-1', applicantName: 'Morgan Hayes', discord: 'mhayes#1204', applicationDate: '01 Dec 2026', status: 'Approved', reviewer: 'Jordan Blake', reviewDate: '02 Dec 2026', decision: 'Approved', notes: 'Good answers', answers: { characterName: 'Morgan', age: '24', experience: 'Experience', scenario: 'Scenario', agreement: 'Agreed' } };
  const ban: DemoBan = { id: 'BAN-1', playerId: 'player-1', playerName: 'Morgan Hayes', discord: 'mhayes#1204', reason: 'Fail RP', type: 'Temporary', startDate: '03 Dec 2026', expiryDate: '10 Dec 2026', staffMember: 'Taylor Reed', status: 'Active' };
  const unban: DemoUnbanRequest = { id: 'UNBAN-1', banId: 'BAN-1', playerId: 'player-1', applicant: 'Morgan Hayes', reason: 'Request review', submissionDate: '04 Dec 2026', status: 'Pending', reviewer: '—', reviewDate: '—', decisionNotes: '' };

  it('combines application, ban, unban, and related audit data without duplicating audited reviews', () => {
    const audit: DemoAuditEvent[] = [
      { id: 'AUD-1', actorName: 'Jordan Blake', actorRole: 'Supervisor', actionType: 'Whitelist approved', targetType: 'Application', targetId: 'APP-1', description: 'Approved whitelist', timestamp: '2026-12-02T10:00:00Z', status: 'Success' },
      { id: 'AUD-2', actorName: 'Supervisor', actorRole: 'Supervisor', actionType: 'Player information updated', targetType: 'Player', targetId: 'player-1', description: 'Updated player information', timestamp: '2026-12-03T10:00:00Z', status: 'Success' }
    ];
    const history = aggregatePlayerHistory(player, [application], [ban], [unban], audit);
    expect(history.map(entry => entry.id)).toEqual(expect.arrayContaining(['APP-1-submitted', 'APP-1-reviewed', 'BAN-1', 'UNBAN-1-submitted', 'AUD-2']));
    expect(history.filter(entry => entry.id === 'AUD-1')).toHaveLength(0);
  });
});

// GET /players as the backend sends it.
const apiPlayers = [
  { id: 'p1', username: 'owner', displayName: 'Owner One', role: 'Owner', accountStatus: 'active', whitelistStatus: 'approved', createdAt: '2026-11-01T10:00:00.000Z' },
  { id: 'p2', username: 'alexm', displayName: 'Alex Morgan', role: 'Citizen', accountStatus: 'active', whitelistStatus: 'pending' },
  { id: 'p3', username: 'boss', displayName: 'Other Owner', role: 'Owner', accountStatus: 'banned', whitelistStatus: 'rejected' }
];
const PLAYERS = `${API_URL}/players`;

describe('PlayersPage', () => {
  let http: HttpTestingController;
  let open: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: TranslocoService, useValue: { setActiveLang: () => undefined } }]
    });
    http = TestBed.inject(HttpTestingController);
    open = vi.spyOn(TestBed.inject(DemoModalService), 'open');
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  // The shared SessionService asks GET /auth/me; the page asks GET /players.
  const create = (role: string, userId = 'p1') => {
    const fixture = TestBed.createComponent(PlayersPage);
    http.expectOne(`${API_URL}/auth/me`).flush({ user: { id: userId, username: 'me', displayName: 'Me', role, accountStatus: 'active', whitelistStatus: 'approved' } });
    const request = http.expectOne(PLAYERS);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ players: apiPlayers });
    fixture.detectChanges();
    return fixture;
  };
  const lastModal = () => open.mock.calls[open.mock.calls.length - 1][0] as DemoModalData;
  const find = (page: PlayersPage, id: string) => page.realPlayers().find(player => player.id === id)!;

  it('loads the players with credentials on creation and lists them', () => {
    const fixture = create('Owner');
    const page = fixture.componentInstance;
    expect(page.realPlayers().map(player => [player.id, player.whitelistStatus, player.accountStatus])).toEqual([
      ['p1', 'Whitelisted', 'Active'], ['p2', 'Pending', 'Active'], ['p3', 'Not whitelisted', 'Suspended']
    ]);
    expect(page.playerRoles()).toEqual(['Owner', 'Citizen']);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Alex Morgan');
    expect(text).toContain('Showing 3 / 3 players');
  });

  it('shows the error message and an empty list when the players cannot be loaded', () => {
    const fixture = TestBed.createComponent(PlayersPage);
    http.expectOne(`${API_URL}/auth/me`).flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(PLAYERS).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith({ title: 'Could not load players', message: 'Log in with Discord again and refresh the page.', tone: 'warning' });
    expect(fixture.componentInstance.realPlayers()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('No players found');
  });

  it('filters by search and goes back to the first page', () => {
    const page = create('Owner').componentInstance;
    page.playerPage.set(2);
    page.setPlayerSearch('alexm');
    expect(page.filteredPlayers().map(player => player.id)).toEqual(['p2']);
    expect(page.playerPage()).toBe(1);
  });

  it('lets the Owner change another player\'s role with PATCH /players/:id/role after the confirmation, then reloads', () => {
    const fixture = create('Owner');
    const page = fixture.componentInstance;
    page.openPlayerDetails(find(page, 'p2'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Change role (Owner only)');
    page.roleChoice.set('Moderator');
    page.changePlayerRole(find(page, 'p2'));
    http.expectNone(`${API_URL}/players/p2/role`);
    expect(lastModal().confirmLabel).toBe('Change role');
    lastModal().onConfirm!();
    const request = http.expectOne(`${API_URL}/players/p2/role`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ role: 'Moderator' });
    request.flush({});
    http.expectOne(PLAYERS).flush({ players: apiPlayers });
    expect(page.selectedPlayer()).toBeNull();
    expect(page.roleChoice()).toBe('');
    expect(lastModal()).toEqual({ title: 'Role changed', message: 'Alex Morgan is now Moderator.', tone: 'success' });
  });

  it('shows the server message when the role change is refused', () => {
    const page = create('Owner').componentInstance;
    page.openPlayerDetails(find(page, 'p2'));
    page.roleChoice.set('Admin');
    page.changePlayerRole(find(page, 'p2'));
    lastModal().onConfirm!();
    http.expectOne(`${API_URL}/players/p2/role`).flush({ success: false, message: 'Only the Owner can change roles.' }, { status: 403, statusText: 'Forbidden' });
    expect(lastModal()).toEqual({ title: 'Role not changed', message: 'Only the Owner can change roles.', tone: 'warning' });
  });

  it('hides the role form from a non-Owner and sends nothing', () => {
    const supervisor = create('Supervisor', 'p9');
    const page = supervisor.componentInstance;
    page.openPlayerDetails(find(page, 'p2'));
    supervisor.detectChanges();
    expect(supervisor.nativeElement.textContent).not.toContain('Change role (Owner only)');
    page.roleChoice.set('Moderator');
    page.changePlayerRole(find(page, 'p2'));
    expect(open).not.toHaveBeenCalled();
    http.expectNone(request => request.method === 'PATCH');
  });

  it('keeps the Owner from changing their own role, another Owner\'s role, or picking the same or no role', () => {
    const page = create('Owner', 'p1').componentInstance;
    expect(page.canChangeRole(find(page, 'p1'))).toBe(false);
    expect(page.canChangeRole(find(page, 'p3'))).toBe(false);
    expect(page.canChangeRole(find(page, 'p2'))).toBe(true);
    page.roleChoice.set('Admin');
    page.changePlayerRole(find(page, 'p1'));
    page.changePlayerRole(find(page, 'p3'));
    page.roleChoice.set('Citizen');
    page.changePlayerRole(find(page, 'p2'));
    page.roleChoice.set('');
    page.changePlayerRole(find(page, 'p2'));
    expect(open).not.toHaveBeenCalled();
    http.expectNone(request => request.method === 'PATCH');
  });

  it('changes the role once only: a second click while the request is in flight sends nothing', () => {
    const page = create('Owner').componentInstance;
    page.roleChoice.set('Moderator');
    page.changePlayerRole(find(page, 'p2'));
    const confirm = lastModal().onConfirm!;
    confirm();
    expect(page.sending()).toBe(true);
    const calls = open.mock.calls.length;
    page.changePlayerRole(find(page, 'p2'));
    confirm();
    expect(open.mock.calls.length).toBe(calls);
    http.expectOne(`${API_URL}/players/p2/role`).flush({ success: false, message: 'Player not found.' }, { status: 404, statusText: 'Not Found' });
    expect(page.sending()).toBe(false);
    expect(lastModal()).toEqual({ title: 'Role not changed', message: 'Player not found.', tone: 'warning' });
  });

  it('describes the directory as real player accounts, in English and Arabic', () => {
    const fixture = create('Owner');
    const intro = () => fixture.nativeElement.querySelector('.players-toolbar p').textContent;
    expect(intro()).toBe('Search and review player accounts.');
    TestBed.inject(LanguageService).setLanguage('ar');
    fixture.detectChanges();
    expect(intro()).toBe('ابحث وراجع حسابات اللاعبين.');
    expect(fixture.nativeElement.querySelector('.players-toolbar').textContent).not.toMatch(/demo|local|sample|test login|تجريب|محلي/i);
  });
});
