import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalData, DemoModalService } from '../../../../core/ui/demo-modal.service';
import { ApplicationsPage } from './applications-page';

const item = (id: string, status: 'pending' | 'approved' | 'rejected', extra: Record<string, unknown> = {}) => ({
  id, username: `user_${id}`, displayName: `Player ${id}`, characterName: 'Alex Morgan', age: 21, experience: 'Three years of roleplay.', scenario: 'Stay calm.',
  status, reviewNotes: '', reviewer: null, reviewedAt: null, createdAt: '2026-12-01T10:00:00.000Z', ...extra
});
const LIST = `${API_URL}/whitelist/applications`;

describe('ApplicationsPage', () => {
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

  // The shared SessionService asks GET /auth/me; the page asks GET /whitelist/applications.
  const create = (role: string, applications = [item('a1', 'pending'), item('a2', 'approved', { reviewer: 'Boss', reviewedAt: '2026-12-02T10:00:00.000Z', reviewNotes: 'Good' })]) => {
    const fixture = TestBed.createComponent(ApplicationsPage);
    http.expectOne(`${API_URL}/auth/me`).flush({ user: { id: 'staff-1', username: 'staff', displayName: 'Staff', role, accountStatus: 'active', whitelistStatus: 'approved' } });
    const request = http.expectOne(LIST);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ applications });
    fixture.detectChanges();
    return fixture;
  };
  const lastModal = () => open.mock.calls[open.mock.calls.length - 1][0] as DemoModalData;

  it('loads the applications with credentials on creation and shows them', () => {
    const fixture = create('Supervisor');
    const rows = fixture.nativeElement.querySelectorAll('.application-table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].querySelector('strong').textContent).toBe('Player a1');
    expect([...fixture.nativeElement.querySelectorAll('.application-table .status-tag')].map((tag: Element) => tag.textContent)).toEqual(['Pending', 'Approved']);
  });

  it('shows the error message when the applications cannot be loaded', () => {
    const fixture = TestBed.createComponent(ApplicationsPage);
    http.expectOne(`${API_URL}/auth/me`).flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(LIST).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(open).toHaveBeenCalledWith({ title: 'Could not load applications', message: 'Log in with Discord again and refresh the page.', tone: 'warning' });
    expect(fixture.nativeElement.querySelector('.empty-state h2').textContent).toBe('No applications found');
  });

  it('approves after the confirmation, then reloads the list and the session', () => {
    const fixture = create('Owner');
    const page = fixture.componentInstance;
    page.openApplicationDetails(page.realApplications()[0]);
    page.requestApplicationDecision(page.realApplications()[0], 'Approved');
    http.expectNone(`${LIST}/a1/approve`); // nothing is sent before the confirmation
    expect(lastModal().confirmLabel).toBe('Approved');
    lastModal().onConfirm!();
    const decision = http.expectOne(`${LIST}/a1/approve`);
    expect(decision.request.method).toBe('POST');
    expect(decision.request.withCredentials).toBe(true);
    expect(decision.request.body).toEqual({ notes: '' });
    decision.flush({});
    http.expectOne(LIST).flush({ applications: [item('a1', 'approved')] });
    http.expectOne(`${API_URL}/auth/me`).flush({ user: { id: 'staff-1', username: 'staff', displayName: 'Staff', role: 'Owner', accountStatus: 'active', whitelistStatus: 'approved' } });
    expect(page.selectedApplication()).toBeNull();
    expect(lastModal()).toEqual({ title: 'Application approved', message: 'The decision was saved.', tone: 'success' });
  });

  it('refuses to reject without a reason, and sends the reason when there is one', () => {
    const fixture = create('Supervisor');
    const page = fixture.componentInstance;
    const application = page.realApplications()[0];
    page.openApplicationDetails(application);
    page.requestApplicationDecision(application, 'Rejected');
    expect(lastModal()).toEqual({ title: 'Rejection reason required', message: 'Enter a reason in the review notes field before rejecting this application.', tone: 'warning' });
    page.setApplicationReviewReason('  Answers too short.  ');
    page.requestApplicationDecision(application, 'Rejected');
    lastModal().onConfirm!();
    const decision = http.expectOne(`${LIST}/a1/reject`);
    expect(decision.request.body).toEqual({ notes: 'Answers too short.' });
    decision.flush({ success: false, message: 'No pending application found.' }, { status: 404, statusText: 'Not Found' });
    expect(lastModal()).toEqual({ title: 'Decision not saved', message: 'No pending application found.', tone: 'warning' });
  });

  it('gives Admin and Moderator read-only access: no decision buttons and no request', () => {
    const fixture = create('Admin');
    const page = fixture.componentInstance;
    page.openApplicationDetails(page.realApplications()[0]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.application-actions')).toBeNull();
    expect(fixture.nativeElement.querySelector('.application-detail .fine-print').textContent).toContain('Read-only access');
    const calls = open.mock.calls.length;
    page.requestApplicationDecision(page.realApplications()[0], 'Approved');
    expect(open.mock.calls.length).toBe(calls);
  });

  it('disables the decision buttons on an application that was already reviewed', () => {
    const fixture = create('Owner');
    const page = fixture.componentInstance;
    page.openApplicationDetails(page.realApplications()[1]);
    fixture.detectChanges();
    const buttons = [...fixture.nativeElement.querySelectorAll('.application-actions button')] as HTMLButtonElement[];
    expect(buttons.map(button => button.disabled)).toEqual([true, true]);
  });

  it('sends one decision only: a second click while the request is in flight sends nothing', () => {
    const page = create('Owner').componentInstance;
    const application = page.realApplications()[0];
    page.openApplicationDetails(application);
    page.requestApplicationDecision(application, 'Approved');
    const confirm = lastModal().onConfirm!;
    confirm();
    expect(page.sending()).toBe(true);
    const calls = open.mock.calls.length;
    page.requestApplicationDecision(application, 'Approved'); // the Approve button again: no new confirmation
    confirm(); // the same confirmation again
    expect(open.mock.calls.length).toBe(calls);
    http.expectOne(`${LIST}/a1/approve`).flush({ message: 'Review notes are required to reject (1000 characters maximum).' }, { status: 400, statusText: 'Bad Request' });
    expect(page.sending()).toBe(false);
    expect(lastModal()).toEqual({ title: 'Decision not saved', message: 'Review notes are required to reject (1000 characters maximum).', tone: 'warning' });
  });

  it('shows the real backend answer to a second decision on an application that was already decided', () => {
    const page = create('Owner').componentInstance;
    const application = page.realApplications()[0];
    page.requestApplicationDecision(application, 'Approved');
    lastModal().onConfirm!();
    http.expectOne(`${LIST}/a1/approve`).flush({ success: true, status: 'approved' });
    http.expectOne(LIST).flush({ applications: [item('a1', 'approved')] });
    http.expectOne(`${API_URL}/auth/me`).flush({ user: { id: 'staff-1', username: 'staff', displayName: 'Staff', role: 'Owner', accountStatus: 'active', whitelistStatus: 'approved' } });
    expect(page.sending()).toBe(false); // free again after a success
    page.setApplicationReviewReason('Too late.');
    page.requestApplicationDecision(application, 'Rejected'); // a stale copy, as when another staff member was faster
    lastModal().onConfirm!();
    // The backend only changes a pending application (review.service.ts); otherwise the controller answers 404.
    http.expectOne(`${LIST}/a1/reject`).flush({ success: false, message: 'No pending application found.' }, { status: 404, statusText: 'Not Found' });
    expect(lastModal()).toEqual({ title: 'Decision not saved', message: 'No pending application found.', tone: 'warning' });
  });

  it('has no "Local demo data" note under the real list, in English or Arabic', () => {
    const fixture = create('Owner');
    const footer = () => (fixture.nativeElement.querySelector('.table-footer').textContent as string).trim();
    expect(footer()).toBe('2 applications');
    TestBed.inject(LanguageService).setLanguage('ar');
    fixture.detectChanges();
    expect(footer()).toBe('2 طلبات');
    expect(fixture.nativeElement.textContent).not.toMatch(/demo|local|sample|test login|تجريب|محلي/i);
  });
});
