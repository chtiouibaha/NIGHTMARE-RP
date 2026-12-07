import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { StaffTicketDetail, StaffTicketRights, StaffTicketSummary, TicketsAdminPage } from './tickets-admin-page';

// GET /tickets/manage, GET /tickets/manage/:id and GET /players as the backend sends them.
const MANAGE = `${API_URL}/tickets/manage`;
const PLAYERS = `${API_URL}/players`;
const LIST = (query = 'page=1&assigned=any') => `${MANAGE}?${query}`;
const ALL: StaffTicketRights = { reply: true, changeStatus: true, assign: true, close: true };
const NONE: StaffTicketRights = { reply: false, changeStatus: false, assign: false, close: false };
const player = { id: 'p1', displayName: 'Alex Morgan', username: 'alexm' };
const summary = (id: string, extra: Partial<StaffTicketSummary> = {}): StaffTicketSummary => ({
  id, reference: '#' + id.toUpperCase(), subject: `Subject ${id}`, category: 'general', status: 'open',
  player, assignee: null, own: false, messageCount: 2,
  createdAt: '2026-12-01T10:00:00.000Z', lastMessageAt: '2026-12-02T10:00:00.000Z', closedAt: null, ...extra
});
const detail = (id: string, extra: Partial<StaffTicketDetail> = {}): StaffTicketDetail => ({
  ...summary(id), can: ALL,
  messages: [
    { id: 'm1', fromStaff: false, authorName: 'Alex Morgan', body: `First message of ${id}`, createdAt: '2026-12-01T10:00:00.000Z' },
    { id: 'm2', fromStaff: true, authorName: 'Sam Supervisor', body: `Staff answer for ${id}`, createdAt: '2026-12-02T10:00:00.000Z' }
  ],
  ...extra
});
const apiPlayers = [
  { id: 's1', username: 'sam', displayName: 'Sam Supervisor', role: 'Supervisor', accountStatus: 'active' },
  { id: 's2', username: 'mo', displayName: 'Mo Moderator', role: 'Moderator', accountStatus: 'active' },
  { id: 's3', username: 'old', displayName: 'Suspended Mod', role: 'Moderator', accountStatus: 'suspended' },
  { id: 'c1', username: 'cit', displayName: 'Some Citizen', role: 'Citizen', accountStatus: 'active' },
  { id: 'p1', username: 'alexm', displayName: 'Alex Morgan', role: 'Moderator', accountStatus: 'active' }
];

describe('TicketsAdminPage', () => {
  let http: HttpTestingController;
  let modal: DemoModalService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: TranslocoService, useValue: { setActiveLang: () => undefined } }]
    });
    http = TestBed.inject(HttpTestingController);
    modal = TestBed.inject(DemoModalService);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  type Fixture = ComponentFixture<TicketsAdminPage>;
  const root = (fixture: Fixture) => fixture.nativeElement as HTMLElement;
  const text = (fixture: Fixture, selector?: string) => (selector ? root(fixture).querySelector(selector)?.textContent : root(fixture).textContent) ?? '';
  const has = (fixture: Fixture, selector: string) => root(fixture).querySelector(selector) !== null;
  const click = (fixture: Fixture, selector: string) => {
    const element = root(fixture).querySelector<HTMLElement>(selector);
    if (!element) throw new Error('missing ' + selector);
    element.click();
    fixture.detectChanges();
  };
  const type = (fixture: Fixture, selector: string, value: string) => {
    const element = root(fixture).querySelector<HTMLInputElement>(selector)!;
    element.value = value;
    element.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const choose = (fixture: Fixture, selector: string, value: string) => {
    const select = root(fixture).querySelector<HTMLSelectElement>(selector)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const get = (url: string): TestRequest => {
    const request = http.expectOne(url);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    return request;
  };
  const answer = (fixture: Fixture, request: TestRequest, body: object) => { request.flush(body); fixture.detectChanges(); };
  const fail = (fixture: Fixture, request: TestRequest, status: number, message?: string) => {
    request.flush(message ? { success: false, message } : null, { status, statusText: 'Error' });
    fixture.detectChanges();
  };
  const listBody = (tickets: StaffTicketSummary[], hasMore = false, can: StaffTicketRights = ALL) => ({ success: true, page: 1, hasMore, can, tickets });
  const create = () => { const fixture = TestBed.createComponent(TicketsAdminPage); fixture.detectChanges(); return fixture; };
  const loaded = (tickets: StaffTicketSummary[] = [summary('a1'), summary('b2', { status: 'answered', assignee: { id: 's1', displayName: 'Sam Supervisor', username: 'sam' } })], hasMore = false) => {
    const fixture = create();
    answer(fixture, get(LIST()), listBody(tickets, hasMore));
    return fixture;
  };
  // A loaded queue with one ticket open; with can.assign the page also asks GET /players once.
  const opened = (ticket: StaffTicketDetail = detail('a1')) => {
    const fixture = loaded([summary(ticket.id, { status: ticket.status, own: ticket.own })]);
    fixture.componentInstance.openTicket(ticket.id);
    fixture.detectChanges();
    answer(fixture, get(`${MANAGE}/${ticket.id}`), { success: true, ticket });
    if (ticket.can.assign) answer(fixture, get(PLAYERS), { players: apiPlayers });
    return fixture;
  };
  // After a successful write: the queue (page 1, same filters) and the ticket are loaded again.
  const reloaded = (fixture: Fixture, ticket: StaffTicketDetail) => {
    answer(fixture, get(LIST()), listBody([summary(ticket.id, { status: ticket.status })]));
    answer(fixture, get(`${MANAGE}/${ticket.id}`), { success: true, ticket });
  };

  describe('the queue', () => {
    it('asks GET /tickets/manage?page=1&assigned=any with credentials, shows loading, then the tickets with player and assignee', () => {
      const fixture = create();
      expect(text(fixture, '.tka-list')).toContain('Loading…');
      answer(fixture, get(LIST()), listBody([summary('a1'), summary('b2', { status: 'answered', own: true, assignee: { id: 's1', displayName: 'Sam Supervisor', username: 'sam' } })]));
      const items = Array.from(root(fixture).querySelectorAll('.tka-item')).map(item => item.textContent ?? '');
      expect(items[0]).toContain('#A1');
      expect(items[0]).toContain('Alex Morgan');
      expect(items[0]).toContain('Unassigned');
      expect(items[0]).toContain('Open');
      expect(items[0]).not.toContain('Your ticket');
      expect(items[1]).toContain('Sam Supervisor');
      expect(items[1]).toContain('Answered');
      expect(items[1]).toContain('Your ticket');
    });

    it('shows an empty state', () => {
      const fixture = loaded([]);
      expect(text(fixture, '.tka-list-empty')).toContain('No tickets match these filters.');
    });

    it('shows an error with Retry, and Retry asks again', () => {
      const fixture = create();
      fail(fixture, get(LIST()), 500);
      expect(text(fixture, '.tka-list-error')).toContain('Could not load the tickets.');
      click(fixture, '.tka-list-retry');
      answer(fixture, get(LIST()), listBody([summary('a1')]));
      expect(has(fixture, '.tka-list-error')).toBe(false);
      expect(text(fixture, '.tka-list')).toContain('Subject a1');
    });

    it('sends the filters to the server and reloads page 1 for each change', () => {
      const fixture = loaded();
      choose(fixture, '.tka-filter-status', 'open');
      answer(fixture, get(LIST('page=1&status=open&assigned=any')), listBody([summary('a1')]));
      choose(fixture, '.tka-filter-category', 'bug');
      answer(fixture, get(LIST('page=1&status=open&category=bug&assigned=any')), listBody([]));
      choose(fixture, '.tka-filter-assigned', 'me');
      answer(fixture, get(LIST('page=1&status=open&category=bug&assigned=me')), listBody([]));
      choose(fixture, '.tka-filter-assigned', 'unassigned');
      answer(fixture, get(LIST('page=1&status=open&category=bug&assigned=unassigned')), listBody([]));
      choose(fixture, '.tka-filter-status', '');
      choose(fixture, '.tka-filter-category', '');
      // The earlier request is cancelled by the newer one; only the newest is answered.
      expect(http.expectOne(LIST('page=1&status=open&category=bug&assigned=unassigned').replace('status=open&', '')).cancelled).toBe(true);
      answer(fixture, get(LIST('page=1&assigned=unassigned')), listBody([summary('c3')]));
      expect(text(fixture, '.tka-list')).toContain('Subject c3');
    });

    it('loads 25 more with Load more (page 2, same filters), without duplicates, and hides the button on the last page', () => {
      const fixture = loaded([summary('a1'), summary('b2')], true);
      choose(fixture, '.tka-filter-status', 'open');
      answer(fixture, get(LIST('page=1&status=open&assigned=any')), listBody([summary('a1'), summary('b2')], true));
      click(fixture, '.tka-more');
      expect(text(fixture, '.tka-more')).toContain('Loading…');
      answer(fixture, get(LIST('page=2&status=open&assigned=any')), { ...listBody([summary('b2'), summary('c3')]), page: 2 });
      expect(fixture.componentInstance.tickets().map(ticket => ticket.id)).toEqual(['a1', 'b2', 'c3']);
      expect(has(fixture, '.tka-more')).toBe(false);
    });

    it('keeps the list and shows a message when Load more fails', () => {
      const fixture = loaded([summary('a1')], true);
      click(fixture, '.tka-more');
      fail(fixture, get(LIST('page=2&assigned=any')), 500);
      expect(text(fixture, '.tka-more-error')).toContain('Could not load more tickets.');
      expect(fixture.componentInstance.tickets().map(ticket => ticket.id)).toEqual(['a1']);
    });

    it('Refresh reloads the queue and the open ticket (no polling)', () => {
      const fixture = opened(detail('a1', { can: NONE }));
      click(fixture, '.tka-refresh');
      reloaded(fixture, detail('a1', { can: NONE, status: 'answered' }));
      expect(text(fixture, '.tka-detail-status')).toBe('Answered');
    });
  });

  describe('one ticket', () => {
    it('loads GET /tickets/manage/:id with credentials and shows staff and player names', () => {
      const fixture = loaded();
      click(fixture, '.tka-item');
      expect(text(fixture, '.tka-detail')).toContain('Loading…');
      answer(fixture, get(`${MANAGE}/a1`), { success: true, ticket: detail('a1', { can: NONE }) });
      const messages = Array.from(root(fixture).querySelectorAll('.tka-msg'));
      expect(messages.map(item => item.querySelector('.tka-author')?.textContent)).toEqual(['Alex Morgan', 'Sam Supervisor']);
      expect(messages.map(item => item.querySelector('.tka-role')?.textContent)).toEqual(['Player', 'Staff']);
      expect(text(fixture, '.tka-player')).toContain('alexm');
    });

    it('shows the server error with Retry, and Retry asks again', () => {
      const fixture = loaded();
      click(fixture, '.tka-item');
      fail(fixture, get(`${MANAGE}/a1`), 404, 'Ticket not found.');
      expect(text(fixture, '.tka-detail-error')).toContain('Ticket not found.');
      click(fixture, '.tka-detail-retry');
      answer(fixture, get(`${MANAGE}/a1`), { success: true, ticket: detail('a1', { can: NONE }) });
      expect(text(fixture, '.tka-detail')).toContain('First message of a1');
    });

    it('ignores a late answer for the ticket you left', () => {
      const fixture = loaded();
      const page = fixture.componentInstance;
      page.openTicket('a1');
      const first = get(`${MANAGE}/a1`);
      page.openTicket('b2');
      fixture.detectChanges();
      answer(fixture, get(`${MANAGE}/b2`), { success: true, ticket: detail('b2', { can: NONE }) });
      if (!first.cancelled) answer(fixture, first, { success: true, ticket: detail('a1', { can: NONE }) });
      expect(first.cancelled).toBe(true);
      expect(page.detail()?.id).toBe('b2');
      expect(text(fixture, '.tka-detail')).not.toContain('a1');
    });

    it('renders ticket text as plain text with white-space: pre-wrap, never as HTML', () => {
      const evil = '<img src=x onerror="alert(1)"><b>bold</b>\nsecond line';
      const fixture = opened(detail('a1', { can: NONE, subject: evil, messages: [{ id: 'm1', fromStaff: false, authorName: evil, body: evil, createdAt: '2026-12-01T10:00:00.000Z' }] }));
      const body = root(fixture).querySelector('.tka-body')!;
      expect(body.textContent).toBe(evil);
      expect(text(fixture, '.tka-detail-subject')).toBe(evil);
      expect(text(fixture, '.tka-author')).toBe(evil);
      expect(root(fixture).querySelector('.tka-detail img, .tka-detail b')).toBeNull();
      expect(getComputedStyle(body).whiteSpace).toBe('pre-wrap');
    });
  });

  describe('can flags', () => {
    const buttons = (fixture: Fixture) => ['.tka-reply-text', '.tka-set-status', '.tka-assign', '.tka-close'].filter(selector => has(fixture, selector));

    it('shows every action when the server allows all of them (and asks GET /players for the assignees)', () => {
      expect(buttons(opened(detail('a1', { can: ALL })))).toEqual(['.tka-reply-text', '.tka-set-status', '.tka-assign', '.tka-close']);
    });

    it('shows no action at all for a read-only viewer (Admin) and never asks for the staff list', () => {
      const fixture = opened(detail('a1', { can: NONE }));
      expect(buttons(fixture)).toEqual([]);
      expect(has(fixture, '.tka-controls')).toBe(false);
    });

    it('follows each flag on its own (Moderator: everything but assign)', () => {
      expect(buttons(opened(detail('a1', { can: { reply: true, changeStatus: true, assign: false, close: true } })))).toEqual(['.tka-reply-text', '.tka-set-status', '.tka-close']);
    });

    it('shows a note and no action on your own ticket (the server sends no rights)', () => {
      const fixture = opened(detail('a1', { own: true, can: NONE }));
      expect(text(fixture, '.tka-own-note')).toContain('This is your own ticket');
      expect(buttons(fixture)).toEqual([]);
    });

    it('on a closed ticket: no reply and no close, but Reopen when the status may change', () => {
      const fixture = opened(detail('a1', { status: 'closed', can: { reply: true, changeStatus: true, assign: false, close: true } }));
      expect(buttons(fixture)).toEqual(['.tka-set-status']);
      expect(text(fixture, '.tka-set-status')).toContain('Reopen');
    });

    it('offers only active staff, never the ticket author, as assignees', () => {
      const fixture = opened(detail('a1', { can: ALL }));
      const options = Array.from(root(fixture).querySelectorAll<HTMLOptionElement>('.tka-assign-select option')).map(option => option.value);
      expect(options).toEqual(['', 's1', 's2']);
    });
  });

  describe('writes', () => {
    it('Reply: nothing sent when empty; POST /replies once (sendOnce), trimmed, with credentials; then reloads', () => {
      const fixture = opened();
      click(fixture, '.tka-send-reply');
      http.expectNone(`${MANAGE}/a1/replies`);
      expect(text(fixture, '.tka-reply-error')).toContain('1 to 2000');
      type(fixture, '.tka-reply-text', '  On it.  ');
      click(fixture, '.tka-send-reply');
      fixture.componentInstance.sendReply();
      const request = http.expectOne(`${MANAGE}/a1/replies`);
      expect(request.request.method).toBe('POST');
      expect(request.request.withCredentials).toBe(true);
      expect(request.request.body).toEqual({ message: 'On it.' });
      answer(fixture, request, { success: true });
      reloaded(fixture, detail('a1', { status: 'answered' }));
      expect(fixture.componentInstance.reply()).toBe('');
    });

    it('Status: PATCH /status once with the chosen status, and shows the server message on 409', () => {
      const fixture = opened();
      choose(fixture, '.tka-status-select', 'answered');
      click(fixture, '.tka-set-status');
      fixture.componentInstance.changeStatus();
      const request = http.expectOne(`${MANAGE}/a1/status`);
      expect(request.request.method).toBe('PATCH');
      expect(request.request.withCredentials).toBe(true);
      expect(request.request.body).toEqual({ status: 'answered' });
      fail(fixture, request, 409, 'The ticket already has this status.');
      expect(text(fixture, '.tka-action-error')).toBe('The ticket already has this status.');
    });

    it('Assign: PATCH /assign with the chosen id, or null for Unassigned; shows the 400 message as it comes', () => {
      const fixture = opened();
      choose(fixture, '.tka-assign-select', 's2');
      click(fixture, '.tka-assign');
      const first = http.expectOne(`${MANAGE}/a1/assign`);
      expect(first.request.method).toBe('PATCH');
      expect(first.request.withCredentials).toBe(true);
      expect(first.request.body).toEqual({ assigneeId: 's2' });
      fail(fixture, first, 400, 'Assign the ticket to an active staff member with Tickets:Manage and Tickets:Reply who is not its author.');
      expect(text(fixture, '.tka-action-error')).toContain('Tickets:Manage and Tickets:Reply');
      choose(fixture, '.tka-assign-select', '');
      click(fixture, '.tka-assign');
      const second = http.expectOne(`${MANAGE}/a1/assign`);
      expect(second.request.body).toEqual({ assigneeId: null });
      answer(fixture, second, { success: true });
      reloaded(fixture, detail('a1'));
      expect(has(fixture, '.tka-action-error')).toBe(false);
    });

    it('Close: asks first, sends POST /close {} once on confirm, then reloads; nothing when cancelled', () => {
      const fixture = opened();
      click(fixture, '.tka-close');
      http.expectNone(`${MANAGE}/a1/close`);
      modal.close();
      http.expectNone(`${MANAGE}/a1/close`);
      click(fixture, '.tka-close');
      expect(modal.modal()?.message).toContain('#A1');
      modal.confirm();
      fixture.componentInstance.confirmClose();
      const request = http.expectOne(`${MANAGE}/a1/close`);
      expect(request.request.method).toBe('POST');
      expect(request.request.withCredentials).toBe(true);
      expect(request.request.body).toEqual({});
      answer(fixture, request, { success: true });
      reloaded(fixture, detail('a1', { status: 'closed' }));
      expect(has(fixture, '.tka-close')).toBe(false);
      expect(has(fixture, '.tka-reply-text')).toBe(false);
    });

    it('shows the 403 message when the server refuses (e.g. your own ticket)', () => {
      const fixture = opened();
      type(fixture, '.tka-reply-text', 'Hello');
      click(fixture, '.tka-send-reply');
      fail(fixture, http.expectOne(`${MANAGE}/a1/replies`), 403, 'You cannot handle your own ticket as staff.');
      expect(text(fixture, '.tka-action-error')).toBe('You cannot handle your own ticket as staff.');
    });
  });

  it('shows its labels in Arabic', () => {
    TestBed.inject(LanguageService).setLanguage('ar');
    const fixture = opened(detail('a1', { status: 'answered' }));
    const all = text(fixture);
    for (const label of ['قائمة التذاكر', 'تحديث', 'كل الحالات', 'مسندة إليّ', 'تمت الإجابة', 'الطاقم', 'اللاعب', 'إرسال الرد', 'إسناد', 'إغلاق التذكرة', 'غير مسندة']) expect(all).toContain(label);
  });
});
