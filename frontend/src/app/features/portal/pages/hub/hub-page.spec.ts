import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { SessionService, SessionUser } from '../../../../core/auth/session.service';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { HubPage } from './hub-page';

// GET /auth/me, GET /players/me/hub and GET /announcements/active as the backend sends them.
const ME = `${API_URL}/auth/me`;
const HUB = `${API_URL}/players/me/hub`;
const ANNOUNCEMENTS = `${API_URL}/announcements/active`;
const me: SessionUser = { id: 'u1', username: 'alexm', displayName: 'Alex Morgan', role: 'Citizen', accountStatus: 'active', whitelistStatus: 'approved' };
const apiHub = {
  account: { createdAt: '2026-10-12T10:00:00.000Z' },
  latestApplication: { characterName: 'Alex Stone', status: 'approved', createdAt: '2026-11-20T10:00:00.000Z', reviewedAt: '2026-11-21T10:00:00.000Z' },
  latestBan: { type: 'temporary', status: 'expired', startsAt: '2026-11-01T10:00:00.000Z', expiresAt: '2026-11-08T10:00:00.000Z', liftedAt: null }
};
const emptyHub = { account: { createdAt: '2026-10-12T10:00:00.000Z' }, latestApplication: null, latestBan: null };
const apiAnnouncements = [{ id: 'n1', title: 'Server restart', message: 'Tonight at 22:00.', dismissible: true }];

describe('HubPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: TranslocoService, useValue: { setActiveLang: () => undefined } }]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  type Fixture = ComponentFixture<HubPage>;
  const text = (fixture: Fixture) => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const panel = (fixture: Fixture, name: string) => (fixture.nativeElement as HTMLElement).querySelector('.hub-' + name)?.textContent ?? '';
  const create = (demoMode?: boolean) => {
    const fixture = TestBed.createComponent(HubPage);
    if (demoMode !== undefined) fixture.componentInstance.demoMode = demoMode;
    fixture.detectChanges();
    return fixture;
  };
  // Answers GET /auth/me; then the page asks for the hub.
  const login = (fixture: Fixture, user: SessionUser = me) => {
    http.expectOne(ME).flush({ user });
    fixture.detectChanges();
  };
  const flushAnnouncements = (fixture: Fixture, announcements = apiAnnouncements) => {
    http.expectOne(ANNOUNCEMENTS).flush({ announcements });
    fixture.detectChanges();
  };
  const flushHub = (fixture: Fixture, hub: unknown = apiHub) => {
    http.expectOne(HUB).flush({ success: true, hub });
    fixture.detectChanges();
  };
  // Logged in, hub and announcements answered.
  const loaded = (hub: unknown = apiHub, demoMode?: boolean) => {
    const fixture = create(demoMode);
    login(fixture);
    flushAnnouncements(fixture);
    flushHub(fixture, hub);
    return fixture;
  };
  const retry = (fixture: Fixture, name: string) => {
    const button = (fixture.nativeElement as HTMLElement).querySelector(`.hub-${name} button`) as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
  };

  describe('logged out', () => {
    it('shows "Checking your session…" until /auth/me answers, and asks nothing about the hub', () => {
      const fixture = create();
      expect(fixture.componentInstance.view()).toBe('checking');
      expect(panel(fixture, 'checking')).toContain('Checking your session…');
      http.expectNone(HUB);
      http.expectOne(ME).flush({}, { status: 401, statusText: 'Unauthorized' });
      flushAnnouncements(fixture);
    });

    it('sends no hub request and shows the login panel, the announcements and the shop link', () => {
      const fixture = create();
      http.expectOne(ME).flush({ success: false, message: 'Authentication token is required.' }, { status: 401, statusText: 'Unauthorized' });
      flushAnnouncements(fixture);
      http.expectNone(HUB);
      expect(fixture.componentInstance.view()).toBe('logged-out');
      expect(panel(fixture, 'login')).toContain('Log in with Discord');
      expect((fixture.nativeElement as HTMLElement).querySelector('.hub-login a')!.getAttribute('href')).toBe('/login');
      expect(panel(fixture, 'announcements')).toContain('Server restart');
      expect((fixture.nativeElement as HTMLElement).querySelector('.hub-shop a')!.getAttribute('href')).toBe('/shop');
      expect(fixture.nativeElement.querySelector('.hub-account')).toBeNull();
      expect(fixture.nativeElement.querySelector('.hub-whitelist')).toBeNull();
      expect(fixture.nativeElement.querySelector('.hub-ban')).toBeNull();
    });
  });

  describe('logged in', () => {
    it('asks GET /players/me/hub once, with credentials, after the session is known', () => {
      const fixture = create();
      http.expectNone(HUB);
      login(fixture);
      const request = http.expectOne(HUB);
      expect(request.request.method).toBe('GET');
      expect(request.request.withCredentials).toBe(true);
      request.flush({ success: true, hub: apiHub });
      flushAnnouncements(fixture);
      fixture.detectChanges();
      http.expectNone(HUB);
    });

    it('shows the account, the whitelist with the latest application, and the ban standing', () => {
      const fixture = loaded();
      expect(fixture.componentInstance.view()).toBe('logged-in');
      const account = panel(fixture, 'account');
      expect(fixture.nativeElement.querySelector('.hub-account .avatar').textContent).toBe('AL');
      for (const value of ['Alex Morgan', 'alexm', 'Citizen', 'active', '2026-10-12']) expect(account).toContain(value);
      const whitelist = panel(fixture, 'whitelist');
      for (const value of ['approved', 'Alex Stone', '2026-11-20', '2026-11-21']) expect(whitelist).toContain(value);
      const ban = panel(fixture, 'ban');
      expect(ban).toContain('No active ban');
      expect(ban).toContain('temporary · expired');
      expect(ban).toContain('2026-11-01');
      expect(ban).toContain('2026-11-08');
      expect(panel(fixture, 'announcements')).toContain('Tonight at 22:00.');
    });

    it('shows an active permanent ban as "Active ban" ending "Never", and a pending application as "Not reviewed yet"', () => {
      const fixture = loaded({
        ...apiHub,
        latestApplication: { ...apiHub.latestApplication, status: 'pending', reviewedAt: null },
        latestBan: { type: 'permanent', status: 'active', startsAt: '2026-12-01T10:00:00.000Z', expiresAt: null, liftedAt: null }
      });
      expect(panel(fixture, 'whitelist')).toContain('Not reviewed yet');
      expect(panel(fixture, 'ban')).toContain('Active ban');
      expect(panel(fixture, 'ban')).toContain('Never');
    });

    it('shows "Loading…" in the whitelist, ban and member-since places while the hub request runs', () => {
      const fixture = create();
      login(fixture);
      flushAnnouncements(fixture);
      expect(fixture.componentInstance.hubState()).toBe('loading');
      expect(panel(fixture, 'whitelist')).toContain('Loading…');
      expect(panel(fixture, 'ban')).toContain('Loading…');
      expect(fixture.nativeElement.querySelector('.hub-member-since').textContent).toContain('Loading…');
      expect(panel(fixture, 'account')).toContain('Alex Morgan'); // the session part shows at once
      flushHub(fixture);
      expect(panel(fixture, 'whitelist')).not.toContain('Loading…');
    });

    it('says "You have not applied yet.", "No bans on record" and "No announcements right now" when empty', () => {
      const fixture = create();
      login(fixture);
      flushAnnouncements(fixture, []);
      flushHub(fixture, emptyHub);
      expect(panel(fixture, 'whitelist')).toContain('You have not applied yet.');
      expect((fixture.nativeElement as HTMLElement).querySelector('.hub-whitelist a')!.getAttribute('href')).toBe('/whitelist');
      expect(panel(fixture, 'ban')).toContain('No bans on record');
      expect(panel(fixture, 'announcements')).toContain('No announcements right now');
    });

    it('shows the hub error with Retry in the whitelist and ban panels; the other panels keep working; Retry asks again', () => {
      const fixture = create();
      login(fixture);
      flushAnnouncements(fixture);
      http.expectOne(HUB).flush({ success: false, message: 'Server error' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      expect(fixture.componentInstance.hubState()).toBe('error');
      expect(panel(fixture, 'whitelist')).toContain('Could not load your whitelist.');
      expect(panel(fixture, 'ban')).toContain('Could not load your ban standing.');
      expect(fixture.nativeElement.querySelector('.hub-member-since').textContent).toContain('Unavailable');
      expect(panel(fixture, 'account')).toContain('Alex Morgan');
      expect(panel(fixture, 'announcements')).toContain('Server restart');
      retry(fixture, 'ban');
      expect(panel(fixture, 'ban')).toContain('Loading…');
      const again = http.expectOne(HUB);
      expect(again.request.withCredentials).toBe(true);
      again.flush({ success: true, hub: apiHub });
      fixture.detectChanges();
      expect(panel(fixture, 'whitelist')).toContain('Alex Stone');
    });

    it('shows the announcements error with its own Retry; the hub panels keep working', () => {
      const fixture = create();
      login(fixture);
      http.expectOne(ANNOUNCEMENTS).flush({}, { status: 500, statusText: 'Server Error' });
      flushHub(fixture);
      expect(panel(fixture, 'announcements')).toContain('Announcements could not be loaded.');
      expect(panel(fixture, 'whitelist')).toContain('Alex Stone');
      retry(fixture, 'announcements');
      expect(panel(fixture, 'announcements')).toContain('Loading…');
      flushAnnouncements(fixture);
      expect(panel(fixture, 'announcements')).toContain('Server restart');
    });

    it('shows the logged-out view when the hub answers 401', () => {
      const fixture = create();
      login(fixture);
      flushAnnouncements(fixture);
      http.expectOne(HUB).flush({ success: false, message: 'Invalid or expired authentication token.' }, { status: 401, statusText: 'Unauthorized' });
      fixture.detectChanges();
      expect(fixture.componentInstance.view()).toBe('logged-out');
      expect(panel(fixture, 'login')).toContain('Log in with Discord');
      expect(fixture.nativeElement.querySelector('.hub-account')).toBeNull();
    });
  });

  describe('account not active', () => {
    it('shows the notice when the hub answers 403 "Your account is not active."', () => {
      const fixture = create();
      login(fixture);
      flushAnnouncements(fixture);
      http.expectOne(HUB).flush({ success: false, message: 'Your account is not active.' }, { status: 403, statusText: 'Forbidden' });
      fixture.detectChanges();
      expect(fixture.componentInstance.view()).toBe('inactive');
      expect(panel(fixture, 'inactive')).toContain('Your account is not active.');
      expect(panel(fixture, 'inactive')).toContain('Contact staff if you think this is a mistake.');
      expect(fixture.nativeElement.querySelector('.hub-account')).toBeNull();
      expect(fixture.nativeElement.querySelector('.hub-whitelist')).toBeNull();
    });

    it('shows the notice, with no hub request, when /auth/me answers 403', () => {
      const fixture = create();
      http.expectOne(ME).flush({ success: false, message: 'Your account is not active.' }, { status: 403, statusText: 'Forbidden' });
      flushAnnouncements(fixture);
      http.expectNone(HUB);
      expect(TestBed.inject(SessionService).state()).toBe('inactive');
      expect(panel(fixture, 'inactive')).toContain('Your account is not active.');
      expect(fixture.nativeElement.querySelector('.hub-login')).toBeNull();
    });
  });

  describe('demo panels', () => {
    const demoTexts = ['FiveM character', 'Purchase history', 'Account linking', 'Open account settings'];

    it('hides the demo panels and the settings link in production (demoMode false)', () => {
      const fixture = loaded(apiHub, false);
      for (const label of demoTexts) expect(text(fixture)).not.toContain(label);
      expect(fixture.nativeElement.querySelector('a[href="/portal/settings"]')).toBeNull();
      expect(text(fixture)).not.toMatch(/demo|sample|ORD-/i);
    });

    it('still shows them in demo mode', () => {
      const fixture = loaded(apiHub, true);
      for (const label of demoTexts) expect(text(fixture)).toContain(label);
    });
  });

  it('shows the new states in Arabic', () => {
    TestBed.inject(LanguageService).setLanguage('ar');
    const fixture = create();
    expect(text(fixture)).toContain('جارٍ التحقق من الجلسة…');
    login(fixture);
    expect(panel(fixture, 'whitelist')).toContain('جارٍ التحميل…');
    http.expectOne(ANNOUNCEMENTS).flush({ announcements: [] });
    http.expectOne(HUB).flush({}, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(panel(fixture, 'whitelist')).toContain('تعذر تحميل حالة القائمة.');
    expect(panel(fixture, 'ban')).toContain('إعادة المحاولة');
    expect(panel(fixture, 'announcements')).toContain('لا توجد إعلانات حاليًا');
    retry(fixture, 'whitelist');
    flushHub(fixture, emptyHub);
    expect(panel(fixture, 'whitelist')).toContain('لم تقدّم طلبًا بعد.');
    expect(panel(fixture, 'ban')).toContain('لا توجد سجلات حظر');
  });

  it('shows server text as plain text, never as HTML', () => {
    const evil = '<img src=x onerror="alert(1)">Bad';
    const fixture = create();
    login(fixture, { ...me, displayName: evil, username: evil });
    flushAnnouncements(fixture, [{ id: 'n1', title: evil, message: evil, dismissible: true }]);
    flushHub(fixture, { ...apiHub, latestApplication: { ...apiHub.latestApplication, characterName: evil } });
    expect(panel(fixture, 'account')).toContain(evil);
    expect(panel(fixture, 'whitelist')).toContain(evil);
    expect(panel(fixture, 'announcements')).toContain(evil);
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
  });

  describe('late answers', () => {
    it('cancels the hub request on logout; its late answer cannot bring the account back', () => {
      const fixture = create();
      login(fixture);
      flushAnnouncements(fixture);
      const request = http.expectOne(HUB);
      TestBed.inject(SessionService).logout();
      http.expectOne(`${API_URL}/auth/logout`).flush({ success: true });
      fixture.detectChanges();
      expect(request.cancelled).toBe(true);
      expect(() => request.flush({ success: true, hub: apiHub })).toThrow();
      fixture.detectChanges();
      expect(fixture.componentInstance.view()).toBe('logged-out');
      expect(fixture.componentInstance.hub()).toBeNull();
      expect(fixture.componentInstance.hubState()).toBe('idle');
      expect(text(fixture)).not.toContain('Alex Stone');
    });

    it('cancels the first load when a second one starts; only the newest answer is shown', () => {
      const fixture = create();
      login(fixture);
      flushAnnouncements(fixture);
      const first = http.expectOne(HUB);
      fixture.componentInstance.retryHub();
      const second = http.expectOne(HUB);
      expect(first.cancelled).toBe(true);
      second.flush({ success: true, hub: emptyHub });
      expect(() => first.flush({ success: true, hub: apiHub })).toThrow();
      fixture.detectChanges();
      expect(fixture.componentInstance.hub()).toEqual(emptyHub);
      expect(panel(fixture, 'whitelist')).toContain('You have not applied yet.');
      expect(text(fixture)).not.toContain('Alex Stone');
    });

    it('cancels the open requests when the page is left', () => {
      const fixture = create();
      login(fixture);
      const hub = http.expectOne(HUB);
      const announcements = http.expectOne(ANNOUNCEMENTS);
      fixture.destroy();
      expect(hub.cancelled).toBe(true);
      expect(announcements.cancelled).toBe(true);
    });
  });
});
