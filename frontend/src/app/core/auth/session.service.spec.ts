import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../config/api';
import { SessionService, SessionUser } from './session.service';

// GET /auth/me and POST /auth/logout as the backend sends them.
const ME = `${API_URL}/auth/me`;
const LOGOUT = `${API_URL}/auth/logout`;
const me: SessionUser = { id: 'u1', username: 'alexm', displayName: 'Alex Morgan', role: 'Citizen', accountStatus: 'active', whitelistStatus: 'approved' };

describe('SessionService', () => {
  let http: HttpTestingController;
  let session: SessionService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
  });

  afterEach(() => http.verify());

  it('asks GET /auth/me once with credentials on creation, and is "loading" with no user until it answers', () => {
    const request = http.expectOne(ME);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    expect(session.state()).toBe('loading');
    expect(session.user()).toBeNull();
    request.flush({ success: true, user: me });
  });

  it('is "logged-in" with the user from the answer', () => {
    http.expectOne(ME).flush({ success: true, user: me });
    expect(session.state()).toBe('logged-in');
    expect(session.user()).toEqual(me);
  });

  it('is "logged-out" with no user on 401 and on other errors', () => {
    http.expectOne(ME).flush({ success: false, message: 'Authentication token is required.' }, { status: 401, statusText: 'Unauthorized' });
    expect(session.state()).toBe('logged-out');
    expect(session.user()).toBeNull();
    session.load();
    http.expectOne(ME).flush({}, { status: 500, statusText: 'Server Error' });
    expect(session.state()).toBe('logged-out');
    expect(session.user()).toBeNull();
  });

  it('is "inactive" with no user when /auth/me answers 403 (account not active)', () => {
    http.expectOne(ME).flush({ success: false, message: 'Your account is not active.' }, { status: 403, statusText: 'Forbidden' });
    expect(session.state()).toBe('inactive');
    expect(session.user()).toBeNull();
  });

  it('load() asks again and keeps the current state until the answer arrives', () => {
    http.expectOne(ME).flush({ success: true, user: me });
    session.load();
    const again = http.expectOne(ME);
    expect(again.request.withCredentials).toBe(true);
    expect(session.state()).toBe('logged-in');
    expect(session.user()).toEqual(me);
    again.flush({ success: true, user: { ...me, role: 'Moderator' } });
    expect(session.user()?.role).toBe('Moderator');
  });

  it('logout() sends POST /auth/logout with credentials, then is "logged-out" with no user', () => {
    http.expectOne(ME).flush({ success: true, user: me });
    session.logout();
    const request = http.expectOne(LOGOUT);
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toBeNull();
    expect(session.user()).toEqual(me); // nothing changes before the server answers
    request.flush({ success: true });
    expect(session.state()).toBe('logged-out');
    expect(session.user()).toBeNull();
  });

  it('keeps the user and the state when logout fails', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    http.expectOne(ME).flush({ success: true, user: me });
    session.logout();
    http.expectOne(LOGOUT).flush({ success: false, message: 'Request origin is not allowed.' }, { status: 403, statusText: 'Forbidden' });
    expect(session.state()).toBe('logged-in');
    expect(session.user()).toEqual(me);
    expect(error).toHaveBeenCalledWith('Logout failed', expect.anything());
    error.mockRestore();
  });
});
