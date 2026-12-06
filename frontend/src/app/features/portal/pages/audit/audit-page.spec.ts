import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { DemoAuditEvent } from '../../../../core/data/demo-store';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { AuditPage, filterAuditEvents } from './audit-page';

const log = (id: string, extra: Record<string, unknown> = {}) => ({
  id, isSystem: false, actorName: 'Alex Morgan', actorRole: 'Owner', actionType: 'Ban created', targetType: 'Player', targetId: 'P-1',
  description: `Event ${id}`, previousValues: null, newValues: null, timestamp: '2026-12-03T10:00:00.000Z', ...extra
});

describe('AuditPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: TranslocoService, useValue: { setActiveLang: () => undefined } }]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const auditRequest = (page: number) => http.expectOne(request => request.url === `${API_URL}/audit-logs` && request.params.get('page') === String(page));

  it('asks for the first page with credentials on creation and shows the events', () => {
    const fixture = TestBed.createComponent(AuditPage);
    const request = auditRequest(1);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.params.keys()).toEqual(['page']); // the page asks for nothing else; the server filters by role
    request.flush({ page: 1, hasMore: false, logs: [log('A-1'), log('A-2', { isSystem: true, actorName: null })] });
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('.audit-table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[1].querySelector('td strong').textContent).toBe('System');
    expect(fixture.nativeElement.textContent).not.toContain('Load older events');
  });

  it('asks for the next page when "Load older events" is clicked and adds the older events', () => {
    const fixture = TestBed.createComponent(AuditPage);
    auditRequest(1).flush({ page: 1, hasMore: true, logs: [log('A-1')] });
    fixture.detectChanges();
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((item: HTMLButtonElement) => item.textContent === 'Load older events') as HTMLButtonElement;
    button.click();
    auditRequest(2).flush({ page: 2, hasMore: false, logs: [log('A-0')] });
    fixture.detectChanges();
    expect(fixture.componentInstance.realAuditEvents().map(event => event.id)).toEqual(['A-1', 'A-0']);
    expect(fixture.nativeElement.textContent).not.toContain('Load older events');
  });

  it('shows the error message when the logs cannot be loaded', () => {
    const open = vi.spyOn(TestBed.inject(DemoModalService), 'open');
    const fixture = TestBed.createComponent(AuditPage);
    auditRequest(1).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(open).toHaveBeenCalledWith({ title: 'Could not load audit logs', message: 'Log in with Discord again and refresh the page.', tone: 'warning' });
    expect(fixture.nativeElement.querySelector('.empty-state h2').textContent).toBe('No audit events found');
  });
});

describe('audit log filtering', () => {
  const events: DemoAuditEvent[] = [
    { id: 'AUD-1', actorName: 'Alex Morgan', actorRole: 'Owner', actionType: 'News article created', targetType: 'NewsArticle', targetId: 'ANN-1', description: 'Created city update', timestamp: '2026-12-03T10:00:00.000Z', status: 'Success' },
    { id: 'AUD-2', actorName: 'Jordan Blake', actorRole: 'Supervisor', actionType: 'Whitelist approved', targetType: 'Application', targetId: 'APP-1', description: 'Approved Morgan Hayes', timestamp: '2026-12-02T10:00:00.000Z', status: 'Success' }
  ];

  it('searches, filters by role/date, and sorts audit events', () => {
    const sort = { key: 'timestamp' as const, direction: 'desc' as const };
    expect(filterAuditEvents(events, 'Morgan Hayes', 'all', 'all', '', sort).map(event => event.id)).toEqual(['AUD-2']);
    expect(filterAuditEvents(events, '', 'all', 'Owner', '2026-12-03', sort).map(event => event.id)).toEqual(['AUD-1']);
    expect(filterAuditEvents(events, '', 'Whitelist approved', 'all', '', { key: 'actionType', direction: 'asc' }).length).toBe(1);
  });
});
