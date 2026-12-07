import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { DEMO_MODE } from '../../../../core/config/demo-mode';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { AdminPage } from './admin-page';

const stats = { players: 12, whitelisted: 7, pendingApplications: 3, suspendedAccounts: 1 };

describe('AdminPage', () => {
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

  const create = (role: string | null) => {
    const fixture = TestBed.createComponent(AdminPage);
    const me = http.expectOne(`${API_URL}/auth/me`); // asked by the shared SessionService, not by the page
    if (role) me.flush({ user: { id: 'u1', username: 'staff', displayName: 'Staff Member', role, accountStatus: 'active', whitelistStatus: 'approved' } });
    else me.flush({}, { status: 401, statusText: 'Unauthorized' });
    return fixture;
  };

  it('asks for the dashboard stats with credentials on creation and shows them', () => {
    const fixture = create('Owner');
    const request = http.expectOne(`${API_URL}/dashboard/stats`);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ stats });
    fixture.detectChanges();
    const numbers = [...fixture.nativeElement.querySelectorAll('.metric-card strong')].map((item: Element) => item.textContent);
    expect(numbers).toEqual(['12', '3', '7', '1']);
    expect(fixture.nativeElement.querySelector('.admin-welcome h2').textContent).toBe('Hello, Staff Member.');
  });

  it('shows the error message when the stats cannot be loaded', () => {
    const open = vi.spyOn(TestBed.inject(DemoModalService), 'open');
    const fixture = create('Owner');
    http.expectOne(`${API_URL}/dashboard/stats`).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(open).toHaveBeenCalledWith({ title: 'Could not load the dashboard', message: 'Log in with Discord again and refresh the page.', tone: 'warning' });
    expect([...fixture.nativeElement.querySelectorAll('.metric-card strong')].map((item: Element) => item.textContent)).toEqual(['0', '0', '0', '0']);
  });

  it('runs the tests in development mode, where the demo links are allowed', () => {
    expect(DEMO_MODE).toBe(true); // tests always run in development mode, so the production branch (DEMO_MODE off) is not covered here
  });

  it('lists every module link for real staff in development mode', () => {
    const fixture = create('Supervisor');
    http.expectOne(`${API_URL}/dashboard/stats`).flush({ stats });
    fixture.detectChanges();
    const hrefs = [...fixture.nativeElement.querySelectorAll('a.admin-module')].map((item: Element) => item.getAttribute('href'));
    expect(hrefs.length).toBe(14);
    expect(hrefs.slice(0, 3)).toEqual(['/admin/players', '/admin/applications', '/admin/bans']);
  });

  it('lists no module link for a visitor without a staff role or demo account', () => {
    const fixture = create(null);
    http.expectOne(`${API_URL}/dashboard/stats`).flush({ stats });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('a.admin-module').length).toBe(0);
  });

  const moduleNames = (element: HTMLElement) => [...element.querySelectorAll('a.admin-module strong')].map(item => item.textContent);
  const moduleHrefs = (element: HTMLElement) => [...element.querySelectorAll('a.admin-module')].map(item => item.getAttribute('href'));

  it('production: shows only the real admin pages to real staff, each with its own Arabic name', () => {
    TestBed.inject(LanguageService).setLanguage('ar');
    const fixture = create('Owner');
    fixture.componentInstance.demoMode = false; // set before the first render
    http.expectOne(`${API_URL}/dashboard/stats`).flush({ stats });
    fixture.detectChanges();
    expect(moduleHrefs(fixture.nativeElement)).toEqual(['/admin/players', '/admin/applications', '/admin/bans', '/admin/shop', '/admin/announcements', '/admin/audit', '/admin/tickets']);
    expect(moduleNames(fixture.nativeElement)).toEqual(['اللاعبون', 'الوايت ليست', 'الحظر', 'المتجر', 'الإعلانات', 'سجل النشاط', 'تذاكر الدعم']);
  });

  it('production: keeps the English names and routes unchanged', () => {
    const fixture = create('Moderator');
    fixture.componentInstance.demoMode = false;
    http.expectOne(`${API_URL}/dashboard/stats`).flush({ stats });
    fixture.detectChanges();
    expect(moduleNames(fixture.nativeElement)).toEqual(['Players', 'Whitelist', 'Bans', 'Shop', 'Announcements', 'Audit logs', 'Support tickets']);
  });

  it('production: a visitor without a staff role sees no link', () => {
    const fixture = create(null);
    fixture.componentInstance.demoMode = false;
    http.expectOne(`${API_URL}/dashboard/stats`).flush({ stats });
    fixture.detectChanges();
    expect(moduleHrefs(fixture.nativeElement)).toEqual([]);
  });

  it('development: every link shows its own Arabic name', () => {
    TestBed.inject(LanguageService).setLanguage('ar');
    const fixture = create('Supervisor');
    http.expectOne(`${API_URL}/dashboard/stats`).flush({ stats });
    fixture.detectChanges();
    expect(moduleNames(fixture.nativeElement)).toEqual(['اللاعبون', 'الوايت ليست', 'الحظر', 'أدوار ديسكورد', 'المتجر', 'المركبات', 'الأعمال', 'المنازل', 'الإعلانات', 'سجل النشاط', 'تذاكر الدعم', 'خادم FiveM', 'التحليلات', 'التكاملات']);
  });

  it('production: has no sample "System status" panel, so the modules take the full width (English)', () => {
    TestBed.inject(LanguageService).setLanguage('en');
    const fixture = create('Owner');
    fixture.componentInstance.demoMode = false;
    http.expectOne(`${API_URL}/dashboard/stats`).flush({ stats });
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.admin-layout aside')).toBeNull();
    expect(element.querySelector('.admin-layout')!.classList).toContain('admin-layout--single');
    expect(element.textContent).not.toMatch(/demo|local|sample|test login|تجريب|محلي/i);
  });

  it('production: has no sample "System status" panel, so the modules take the full width (Arabic)', () => {
    TestBed.inject(LanguageService).setLanguage('ar');
    const fixture = create('Owner');
    fixture.componentInstance.demoMode = false;
    http.expectOne(`${API_URL}/dashboard/stats`).flush({ stats });
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.admin-layout aside')).toBeNull();
    expect(element.querySelector('.admin-layout')!.classList).toContain('admin-layout--single');
    expect(element.textContent).not.toMatch(/demo|local|sample|test login|تجريب|محلي/i);
  });

  it('development: keeps the sample "System status" panel', () => {
    const fixture = create('Owner');
    http.expectOne(`${API_URL}/dashboard/stats`).flush({ stats });
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.admin-layout aside h2')!.textContent).toBe('System status');
    expect(element.querySelector('.admin-layout')!.classList).not.toContain('admin-layout--single');
  });
});
