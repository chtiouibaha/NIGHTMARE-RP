import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { DemoModalData, DemoModalService } from '../../../../core/ui/demo-modal.service';
import { BansPage } from './bans-page';

// GET /bans and GET /players as the backend sends them.
const apiBans = [
  { id: 'b1', playerId: 'p2', username: 'alexm', displayName: 'Alex Morgan', reason: 'Fail RP twice', type: 'temporary', status: 'active', startsAt: '2026-12-01', expiresAt: '2026-12-08', staffMember: 'Staff' },
  { id: 'b2', playerId: null, username: null, displayName: null, reason: 'Cheating', type: 'permanent', status: 'lifted', startsAt: '2026-11-01', expiresAt: null, staffMember: null }
];
const apiPlayers = [
  { id: 'p1', username: 'owner', displayName: 'Owner One', role: 'Owner', accountStatus: 'active', whitelistStatus: 'approved' },
  { id: 'p2', username: 'alexm', displayName: 'Alex Morgan', role: 'Citizen', accountStatus: 'active', whitelistStatus: 'approved' }
];
const BANS = `${API_URL}/bans`;
const PLAYERS = `${API_URL}/players`;

describe('BansPage', () => {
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

  // The shared SessionService asks GET /auth/me; the page asks GET /bans and GET /players.
  const flushLists = () => {
    for (const url of [BANS, PLAYERS]) {
      const request = http.expectOne(url);
      expect(request.request.method).toBe('GET');
      expect(request.request.withCredentials).toBe(true);
      request.flush(url === BANS ? { bans: apiBans } : { players: apiPlayers });
    }
  };
  const create = (role: string) => {
    const fixture = TestBed.createComponent(BansPage);
    http.expectOne(`${API_URL}/auth/me`).flush({ user: { id: 'p1', username: 'me', displayName: 'Me', role, accountStatus: 'active', whitelistStatus: 'approved' } });
    flushLists();
    fixture.detectChanges();
    return fixture;
  };
  const lastModal = () => open.mock.calls[open.mock.calls.length - 1][0] as DemoModalData;
  const fillForm = (page: BansPage, type: 'temporary' | 'permanent') => {
    page.setBanPlayerId('p2');
    page.setBanReasonText('  Fail RP again  ');
    page.setBanTypeChoice(type);
    page.setBanDays('14');
  };

  it('loads the bans and the players with credentials on creation and lists them', () => {
    const fixture = create('Owner');
    const page = fixture.componentInstance;
    expect(page.realBans().map(ban => [ban.id, ban.playerName, ban.discord, ban.type, ban.status, ban.expiryDate, ban.staffMember])).toEqual([
      ['b1', 'Alex Morgan', 'alexm', 'Temporary', 'Active', '2026-12-08', 'Staff'],
      ['b2', 'Deleted account', '—', 'Permanent', 'Lifted', 'Never', '—']
    ]);
    expect(page.realPlayers().map(player => player.id)).toEqual(['p1', 'p2']);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Fail RP twice');
    expect(text).toContain('2 ban records');
    expect(text).toContain('Ban a player');
  });

  it('shows the error message and an empty list when the bans cannot be loaded', () => {
    const fixture = TestBed.createComponent(BansPage);
    http.expectOne(`${API_URL}/auth/me`).flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(BANS).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    http.expectOne(PLAYERS).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(open).toHaveBeenCalledWith({ title: 'Could not load bans', message: 'Log in with Discord again and refresh the page.', tone: 'warning' });
    expect(open).toHaveBeenCalledWith({ title: 'Could not load players', message: 'Log in with Discord again and refresh the page.', tone: 'warning' });
    expect(fixture.componentInstance.realBans()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('No bans found');
  });

  it('creates a temporary ban with POST /bans after the confirmation, then reloads both lists', () => {
    const page = create('Supervisor').componentInstance;
    fillForm(page, 'temporary');
    page.submitBan();
    http.expectNone(BANS);
    expect(lastModal().confirmLabel).toBe('Ban player');
    expect(lastModal().message).toContain('Alex Morgan (14 days)');
    lastModal().onConfirm!();
    const request = http.expectOne(request => request.method === 'POST' && request.url === BANS);
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ playerId: 'p2', reason: 'Fail RP again', type: 'temporary', days: 14 });
    request.flush({}, { status: 201, statusText: 'Created' });
    flushLists();
    expect(page.banPlayerId()).toBe('');
    expect(page.banReasonText()).toBe('');
    expect(lastModal()).toEqual({ title: 'Player banned', message: 'Alex Morgan is banned.', tone: 'success' });
  });

  it('sends a permanent ban without days, and shows the server message on an error', () => {
    const page = create('Owner').componentInstance;
    fillForm(page, 'permanent');
    page.submitBan();
    lastModal().onConfirm!();
    const request = http.expectOne(request => request.method === 'POST' && request.url === BANS);
    expect(request.request.body).toEqual({ playerId: 'p2', reason: 'Fail RP again', type: 'permanent' });
    request.flush({ message: 'This player already has an active ban.' }, { status: 409, statusText: 'Conflict' });
    expect(lastModal()).toEqual({ title: 'Ban not created', message: 'This player already has an active ban.', tone: 'warning' });
  });

  it('sends nothing without a player or with a reason under 5 characters', () => {
    const page = create('Owner').componentInstance;
    page.setBanReasonText('Long enough reason');
    page.submitBan();
    expect(lastModal()).toEqual({ title: 'Ban not created', message: 'Choose a player and write a reason of at least 5 characters.', tone: 'warning' });
    page.setBanPlayerId('p2');
    page.setBanReasonText('  abc ');
    page.submitBan();
    expect(lastModal().title).toBe('Ban not created');
    expect(lastModal().onConfirm).toBeUndefined();
    http.expectNone(request => request.method === 'POST');
  });

  it('lifts an active ban with POST /bans/:id/lift after the confirmation, then reloads; shows the server message on an error', () => {
    const page = create('Owner').componentInstance;
    const active = page.realBans()[0];
    page.liftBan(active);
    http.expectNone(`${BANS}/b1/lift`);
    expect(lastModal().confirmLabel).toBe('Lift ban');
    lastModal().onConfirm!();
    const request = http.expectOne(`${BANS}/b1/lift`);
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({});
    request.flush({});
    flushLists();
    expect(lastModal()).toEqual({ title: 'Ban lifted', message: 'Alex Morgan can log in again.', tone: 'success' });
    page.liftBan(active);
    lastModal().onConfirm!();
    http.expectOne(`${BANS}/b1/lift`).flush({ success: false, message: 'No active ban found.' }, { status: 404, statusText: 'Not Found' });
    expect(lastModal()).toEqual({ title: 'Ban not lifted', message: 'No active ban found.', tone: 'warning' });
  });

  it('does not lift a ban that is not active', () => {
    const page = create('Owner').componentInstance;
    page.liftBan(page.realBans()[1]);
    expect(open).not.toHaveBeenCalled();
    http.expectNone(request => request.method === 'POST');
  });

  it('gives Admin read-only access: no ban form, no lift button and no write request', () => {
    const fixture = create('Admin');
    const page = fixture.componentInstance;
    const text = fixture.nativeElement.textContent;
    expect(text).not.toContain('Ban a player');
    expect(text).not.toContain('Lift ban');
    fillForm(page, 'temporary');
    page.submitBan();
    expect(lastModal().onConfirm).toBeUndefined();
    const calls = open.mock.calls.length;
    page.liftBan(page.realBans()[0]);
    expect(open.mock.calls.length).toBe(calls);
    http.expectNone(request => request.method === 'POST');
  });

  it('filters by search, type and status', () => {
    const page = create('Owner').componentInstance;
    page.setBanSearch('cheat');
    expect(page.filteredBans().map(ban => ban.id)).toEqual(['b2']);
    page.setBanSearch('');
    page.setBanTypeFilter('Temporary');
    expect(page.filteredBans().map(ban => ban.id)).toEqual(['b1']);
    page.setBanTypeFilter('all');
    page.setBanStatusFilter('Lifted');
    expect(page.filteredBans().map(ban => ban.id)).toEqual(['b2']);
  });

  it('sends one ban only: a second click on Ban player while the request is in flight sends nothing', () => {
    const page = create('Owner').componentInstance;
    fillForm(page, 'permanent');
    page.submitBan();
    const confirm = lastModal().onConfirm!;
    confirm();
    expect(page.sending()).toBe(true);
    const calls = open.mock.calls.length;
    page.submitBan(); // the Ban player button again: no new confirmation
    confirm(); // the same confirmation again
    expect(open.mock.calls.length).toBe(calls);
    http.expectOne(request => request.method === 'POST' && request.url === BANS).flush({ success: false, message: 'This player already has an active ban.' }, { status: 409, statusText: 'Conflict' });
    expect(page.sending()).toBe(false);
    expect(lastModal()).toEqual({ title: 'Ban not created', message: 'This player already has an active ban.', tone: 'warning' });
    page.submitBan(); // free again after the error: the user can retry
    expect(lastModal().confirmLabel).toBe('Ban player');
  });

  it('lifts once only: a second click on Lift ban while the request is in flight sends nothing', () => {
    const page = create('Owner').componentInstance;
    const active = page.realBans()[0];
    page.liftBan(active);
    const confirm = lastModal().onConfirm!;
    confirm();
    const calls = open.mock.calls.length;
    page.liftBan(active);
    confirm();
    expect(open.mock.calls.length).toBe(calls);
    http.expectOne(`${BANS}/b1/lift`).flush({ success: false, message: 'No active ban found.' }, { status: 404, statusText: 'Not Found' });
    expect(page.sending()).toBe(false);
    expect(lastModal()).toEqual({ title: 'Ban not lifted', message: 'No active ban found.', tone: 'warning' });
  });
});
