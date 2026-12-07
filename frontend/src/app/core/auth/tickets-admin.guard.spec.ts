import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { Observable } from 'rxjs';
import { API_URL } from '../config/api';
import { ticketsAdminGuard } from './tickets-admin.guard';

// The guard only asks the real API (GET /tickets/manage, Tickets:Manage); the backend decides.
describe('ticketsAdminGuard', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const run = () => {
    let result: boolean | UrlTree | undefined;
    const guard = TestBed.runInInjectionContext(() => ticketsAdminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)) as Observable<boolean | UrlTree>;
    guard.subscribe(value => (result = value));
    const request = http.expectOne(`${API_URL}/tickets/manage`);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    return { request, result: () => result };
  };

  it('lets staff with Tickets:Manage in', () => {
    const { request, result } = run();
    request.flush({ success: true, page: 1, hasMore: false, can: {}, tickets: [] });
    expect(result()).toBe(true);
  });

  it('sends you to /login on 401, 403 or a server error', () => {
    for (const status of [401, 403, 500]) {
      const { request, result } = run();
      request.flush({ success: false }, { status, statusText: 'Error' });
      expect((result() as UrlTree).toString()).toBe('/login');
    }
  });
});
