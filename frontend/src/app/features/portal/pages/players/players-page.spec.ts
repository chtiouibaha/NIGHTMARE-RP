import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoPlayer } from '../../../../core/data/demo-store';
import { DemoModalData, DemoModalService } from '../../../../core/ui/demo-modal.service';
import { PlayersPage, filterDemoPlayers } from './players-page';

// The block below moved unchanged from portal-page.spec.ts (only the import changed).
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

// GET /players as the backend sends it.
const apiPlayers = [
  { id: 'p1', username: 'owner', displayName: 'Owner One', role: 'Owner', accountStatus: 'active', whitelistStatus: 'approved', createdAt: '2026-11-01T10:00:00.000Z' },
  { id: 'p2', username: 'alexm', displayName: 'Alex Morgan', role: 'Citizen', accountStatus: 'active', whitelistStatus: 'pending' },
  { id: 'p3', username: 'boss', displayName: 'Other Owner', role: 'Owner', accountStatus: 'banned', whitelistStatus: 'rejected' }
];
const PLAYERS = `${API_URL}/players`;
const HISTORY = (id: string) => `${API_URL}/players/${id}/history`;
// GET /players/:id/history as the backend sends it.
const apiHistory = {
  applications: { items: [{ id: 'a1', status: 'approved', characterName: 'Alex Stone', createdAt: '2026-11-20T10:00:00.000Z', reviewedAt: '2026-11-21T10:00:00.000Z', reviewer: 'Owner One' }], total: 1, hasMore: false },
  bans: { items: [
    { id: 'b2', reason: 'Fail RP twice', type: 'temporary', status: 'active', startsAt: '2026-12-01T10:00:00.000Z', expiresAt: '2026-12-08T10:00:00.000Z', liftedAt: null },
    { id: 'b1', reason: 'Cheating', type: 'permanent', status: 'lifted', startsAt: '2026-11-01T10:00:00.000Z', expiresAt: null, liftedAt: '2026-11-02T10:00:00.000Z' }
  ], total: 2, hasMore: false },
  audit: { items: [
    { id: 'e2', action: 'ban.created', isSystem: false, actorName: 'Owner One', createdAt: '2026-12-01T10:00:00.000Z' },
    { id: 'e1', action: 'ban.expired', isSystem: true, actorName: null, createdAt: '2026-11-15T10:00:00.000Z' }
  ], total: 57, hasMore: true }
};
const otherHistory = {
  applications: { items: [{ id: 'a9', status: 'rejected', characterName: 'Boss Character', createdAt: '2026-10-01T10:00:00.000Z', reviewedAt: null, reviewer: null }], total: 1, hasMore: false },
  bans: { items: [], total: 0, hasMore: false },
  audit: { items: [], total: 0, hasMore: false }
};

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
    http.expectOne(HISTORY('p2')).flush({ success: true, history: apiHistory });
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
    http.expectOne(HISTORY('p2')).flush({ success: true, history: apiHistory });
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
    http.expectOne(HISTORY('p2')).flush({ success: true, history: apiHistory });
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

  describe('profile history', () => {
    const text = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.textContent ?? '';
    const section = (fixture: { nativeElement: HTMLElement }, name: string) => fixture.nativeElement.querySelector('.history-' + name)?.textContent ?? '';
    const meta = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.querySelector('.application-meta')?.textContent ?? '';

    it('asks GET /players/:id/history once with credentials when a profile opens', () => {
      const fixture = create('Owner');
      fixture.componentInstance.openPlayerDetails(find(fixture.componentInstance, 'p2'));
      const request = http.expectOne(HISTORY('p2'));
      expect(request.request.method).toBe('GET');
      expect(request.request.withCredentials).toBe(true);
      request.flush({ success: true, history: apiHistory });
      fixture.detectChanges();
      fixture.detectChanges();
      http.expectNone(HISTORY('p2')); // no second request
    });

    it('shows the three sections, the counts and the current ban from the server answer', () => {
      const fixture = create('Owner');
      const page = fixture.componentInstance;
      page.openPlayerDetails(find(page, 'p2'));
      http.expectOne(HISTORY('p2')).flush({ success: true, history: apiHistory });
      fixture.detectChanges();
      expect(page.historyState()).toBe('loaded');
      expect(section(fixture, 'applications')).toContain('Alex Stone');
      expect(section(fixture, 'applications')).toContain('approved');
      expect(section(fixture, 'applications')).toContain('Owner One');
      expect(section(fixture, 'bans')).toContain('Fail RP twice');
      expect(section(fixture, 'bans')).toContain('Cheating');
      expect(section(fixture, 'audit')).toContain('ban.created');
      expect(section(fixture, 'audit')).toContain('System');
      expect(section(fixture, 'audit')).toContain('Showing the newest 2 / 57');
      expect(fixture.nativeElement.querySelector('.history-current-ban').textContent).toContain('active · temporary · until 2026-12-08');
      expect(fixture.nativeElement.querySelector('.history-count-bans strong').textContent).toBe('2');
      expect(fixture.nativeElement.querySelector('.history-count-applications strong').textContent).toBe('1');
      expect(fixture.nativeElement.querySelector('.history-count-audit strong').textContent).toBe('57');
    });

    it('shows server text as plain text, never as HTML', () => {
      const fixture = create('Owner');
      const page = fixture.componentInstance;
      page.openPlayerDetails(find(page, 'p2'));
      const reason = '<img src=x onerror="alert(1)">Bad';
      http.expectOne(HISTORY('p2')).flush({ success: true, history: { ...apiHistory, bans: { items: [{ ...apiHistory.bans.items[0], reason }], total: 1, hasMore: false } } });
      fixture.detectChanges();
      expect(section(fixture, 'bans')).toContain(reason);
      expect(fixture.nativeElement.querySelector('.history-bans img')).toBeNull();
    });

    it('shows "Loading history…" in place of the counts while the request runs', () => {
      const fixture = create('Owner');
      const page = fixture.componentInstance;
      page.openPlayerDetails(find(page, 'p2'));
      fixture.detectChanges();
      expect(page.historyState()).toBe('loading');
      expect(meta(fixture)).toContain('Loading history…');
      expect(meta(fixture)).not.toContain('Recorded bans');
      expect(fixture.nativeElement.querySelector('.player-history--server')).toBeNull();
      http.expectOne(HISTORY('p2')).flush({ success: true, history: apiHistory });
      fixture.detectChanges();
      expect(meta(fixture)).not.toContain('Loading history…');
    });

    it('shows the error with a Retry button; Retry asks again; the role change keeps working', () => {
      const fixture = create('Owner');
      const page = fixture.componentInstance;
      page.openPlayerDetails(find(page, 'p2'));
      http.expectOne(HISTORY('p2')).flush({ success: false, message: 'Server error' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      expect(page.historyState()).toBe('error');
      expect(meta(fixture)).toContain('History could not be loaded.');
      expect(text(fixture)).toContain('Change role (Owner only)');
      expect(text(fixture)).toContain('Alex Morgan');
      // The role change still works while the history is in error.
      page.roleChoice.set('Moderator');
      page.changePlayerRole(find(page, 'p2'));
      expect(lastModal().confirmLabel).toBe('Change role');
      // Retry asks the server again and shows the answer.
      const retry = Array.from(fixture.nativeElement.querySelectorAll('.history-state button') as NodeListOf<HTMLButtonElement>).find(button => button.textContent === 'Retry')!;
      retry.click();
      fixture.detectChanges();
      expect(meta(fixture)).toContain('Loading history…');
      const again = http.expectOne(HISTORY('p2'));
      expect(again.request.withCredentials).toBe(true);
      again.flush({ success: true, history: apiHistory });
      fixture.detectChanges();
      expect(page.historyState()).toBe('loaded');
      expect(section(fixture, 'bans')).toContain('Fail RP twice');
    });

    it('says "No applications", "No bans" and "No events" for empty sections', () => {
      const fixture = create('Owner');
      const page = fixture.componentInstance;
      page.openPlayerDetails(find(page, 'p2'));
      const empty = { items: [], total: 0, hasMore: false };
      http.expectOne(HISTORY('p2')).flush({ success: true, history: { applications: empty, bans: empty, audit: empty } });
      fixture.detectChanges();
      expect(section(fixture, 'applications')).toContain('No applications');
      expect(section(fixture, 'bans')).toContain('No bans');
      expect(section(fixture, 'audit')).toContain('No events');
      expect(fixture.nativeElement.querySelector('.history-current-ban').textContent).toContain('No bans');
      expect(fixture.nativeElement.querySelector('.history-count-bans strong').textContent).toBe('0');
    });

    it('says "Not available for your role" for a section the server sent as null, in English and Arabic', () => {
      const fixture = create('Moderator', 'p9');
      const page = fixture.componentInstance;
      page.openPlayerDetails(find(page, 'p2'));
      http.expectOne(HISTORY('p2')).flush({ success: true, history: { ...apiHistory, bans: null, audit: null } });
      fixture.detectChanges();
      expect(section(fixture, 'applications')).toContain('Alex Stone');
      expect(section(fixture, 'bans')).toContain('Not available for your role');
      expect(section(fixture, 'audit')).toContain('Not available for your role');
      expect(fixture.nativeElement.querySelector('.history-current-ban').textContent).toContain('Not available for your role');
      expect(fixture.nativeElement.querySelector('.history-count-audit strong').textContent).toBe('Not available for your role');
      TestBed.inject(LanguageService).setLanguage('ar');
      fixture.detectChanges();
      expect(section(fixture, 'bans')).toContain('غير متاح لدورك');
    });

    it('shows the loading and error labels in Arabic', () => {
      const fixture = create('Owner');
      const page = fixture.componentInstance;
      TestBed.inject(LanguageService).setLanguage('ar');
      page.openPlayerDetails(find(page, 'p2'));
      fixture.detectChanges();
      expect(meta(fixture)).toContain('جارٍ تحميل السجل…');
      http.expectOne(HISTORY('p2')).flush({}, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      expect(meta(fixture)).toContain('تعذر تحميل السجل.');
      expect(meta(fixture)).toContain('إعادة المحاولة');
    });

    it('cancels the first request when a second player is opened', () => {
      const fixture = create('Owner');
      const page = fixture.componentInstance;
      page.openPlayerDetails(find(page, 'p2'));
      page.openPlayerDetails(find(page, 'p3'));
      const first = http.expectOne(HISTORY('p2'));
      const second = http.expectOne(HISTORY('p3'));
      expect(first.cancelled).toBe(true);
      expect(second.cancelled).toBe(false);
      second.flush({ success: true, history: otherHistory });
    });

    it('never shows player A\'s late answer on player B', () => {
      const fixture = create('Owner');
      const page = fixture.componentInstance;
      page.openPlayerDetails(find(page, 'p2'));
      const first = http.expectOne(HISTORY('p2'));
      page.openPlayerDetails(find(page, 'p3'));
      http.expectOne(HISTORY('p3')).flush({ success: true, history: otherHistory });
      // A's answer arrives after B's: it was cancelled, so it cannot reach the page.
      expect(() => first.flush({ success: true, history: apiHistory })).toThrow();
      fixture.detectChanges();
      expect(page.selectedPlayer()?.id).toBe('p3');
      expect(section(fixture, 'applications')).toContain('Boss Character');
      expect(text(fixture)).not.toContain('Alex Stone');
      expect(text(fixture)).not.toContain('Fail RP twice');
    });

    it('ignores an answer for a player who is no longer the open profile, even if it was not cancelled', () => {
      const fixture = create('Owner');
      const page = fixture.componentInstance;
      page.openPlayerDetails(find(page, 'p2'));
      const request = http.expectOne(HISTORY('p2'));
      page.selectedPlayer.set(find(page, 'p3')); // the open profile changes without a new history request
      request.flush({ success: true, history: apiHistory });
      fixture.detectChanges();
      expect(page.history()).toBeNull();
      expect(page.historyState()).toBe('loading');
      expect(text(fixture)).not.toContain('Alex Stone');
    });

    it('cancels the request and clears the history when the profile closes', () => {
      const page = create('Owner').componentInstance;
      page.openPlayerDetails(find(page, 'p2'));
      page.closePlayerDetails();
      expect(http.expectOne(HISTORY('p2')).cancelled).toBe(true);
      expect(page.history()).toBeNull();
      expect(page.historyState()).toBe('idle');
    });
  });
});
