import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { TicketDetail, TicketSummary, TicketsPage } from './tickets-page';

// GET /tickets/mine and GET /tickets/mine/:id as the backend sends them (own tickets, no staff names).
const MINE = `${API_URL}/tickets/mine`;
const LIST = (page = 1) => `${MINE}?page=${page}`;
const summary = (id: string, extra: Partial<TicketSummary> = {}): TicketSummary => ({
  id, reference: '#' + id.toUpperCase(), subject: `Subject ${id}`, category: 'general', status: 'open', messageCount: 1,
  createdAt: '2026-12-01T10:00:00.000Z', lastMessageAt: '2026-12-02T10:00:00.000Z', closedAt: null, ...extra
});
const detail = (id: string, extra: Partial<TicketDetail> = {}): TicketDetail => ({
  ...summary(id),
  messages: [
    { id: 'm1', fromStaff: false, body: `First message of ${id}`, createdAt: '2026-12-01T10:00:00.000Z' },
    { id: 'm2', fromStaff: true, body: `Staff answer for ${id}`, createdAt: '2026-12-02T10:00:00.000Z' }
  ],
  ...extra
});
const VALID_MESSAGE = 'My car disappeared after the restart.';

describe('TicketsPage', () => {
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

  type Fixture = ComponentFixture<TicketsPage>;
  const root = (fixture: Fixture) => fixture.nativeElement as HTMLElement;
  const text = (fixture: Fixture, selector?: string) => (selector ? root(fixture).querySelector(selector)?.textContent : root(fixture).textContent) ?? '';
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
  // Expects one GET with credentials and answers it.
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
  const create = () => { const fixture = TestBed.createComponent(TicketsPage); fixture.detectChanges(); return fixture; };
  const loaded = (tickets: TicketSummary[] = [summary('a1'), summary('b2', { status: 'answered' })], hasMore = false) => {
    const fixture = create();
    answer(fixture, get(LIST()), { success: true, page: 1, hasMore, tickets });
    return fixture;
  };
  // A loaded list with ticket a1 open.
  const opened = (ticket: TicketDetail = detail('a1')) => {
    const fixture = loaded([summary(ticket.id, { status: ticket.status })]);
    fixture.componentInstance.openTicket(ticket.id);
    fixture.detectChanges();
    answer(fixture, get(`${MINE}/${ticket.id}`), { success: true, ticket });
    return fixture;
  };
  const openComposer = (fixture: Fixture) => click(fixture, '.tk-new');
  const fillForm = (fixture: Fixture, subject: string, message: string, category = 'bug') => {
    type(fixture, '.tk-subject', subject);
    type(fixture, '.tk-message', message);
    const select = root(fixture).querySelector<HTMLSelectElement>('.tk-category')!;
    select.value = category;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const submit = (fixture: Fixture) => click(fixture, '.tk-submit');

  describe('the list', () => {
    it('asks GET /tickets/mine?page=1 with credentials and shows a loading state first', () => {
      const fixture = create();
      expect(text(fixture, '.tk-list')).toContain('Loading…');
      answer(fixture, get(LIST()), { success: true, page: 1, hasMore: false, tickets: [summary('a1')] });
      expect(text(fixture, '.tk-list')).not.toContain('Loading…');
    });

    it('shows the reference, the subject, the category and the status, with "Staff replied" only on answered tickets', () => {
      const fixture = loaded([summary('a1'), summary('b2', { status: 'answered', category: 'player_report' }), summary('c3', { status: 'closed' })]);
      const items = Array.from(root(fixture).querySelectorAll('.tk-item')).map(item => item.textContent ?? '');
      expect(items).toHaveLength(3);
      expect(items[0]).toContain('#A1');
      expect(items[0]).toContain('Subject a1');
      expect(items[0]).toContain('General');
      expect(items[0]).toContain('Open');
      expect(items[0]).not.toContain('Staff replied');
      expect(items[1]).toContain('Answered');
      expect(items[1]).toContain('Player report');
      expect(items[1]).toContain('Staff replied');
      expect(items[2]).toContain('Closed');
      expect(items[2]).not.toContain('Staff replied');
    });

    it('shows an empty state when you have no tickets', () => {
      const fixture = loaded([]);
      expect(text(fixture, '.tk-list-empty')).toContain('You have no tickets yet.');
      expect(root(fixture).querySelector('.tk-item')).toBeNull();
    });

    it('shows an error with Retry, and Retry asks again', () => {
      const fixture = create();
      fail(fixture, get(LIST()), 500);
      expect(text(fixture, '.tk-list-error')).toContain('Could not load your tickets.');
      click(fixture, '.tk-list-retry');
      expect(text(fixture, '.tk-list')).toContain('Loading…');
      answer(fixture, get(LIST()), { success: true, page: 1, hasMore: false, tickets: [summary('a1')] });
      expect(root(fixture).querySelector('.tk-list-error')).toBeNull();
      expect(text(fixture, '.tk-list')).toContain('Subject a1');
    });

    it('loads 20 more with Load more (page 2), without duplicates, and hides the button on the last page', () => {
      const fixture = loaded([summary('a1'), summary('b2')], true);
      click(fixture, '.tk-more');
      expect(text(fixture, '.tk-more')).toContain('Loading…');
      answer(fixture, get(LIST(2)), { success: true, page: 2, hasMore: false, tickets: [summary('b2'), summary('c3')] });
      expect(fixture.componentInstance.tickets().map(ticket => ticket.id)).toEqual(['a1', 'b2', 'c3']);
      expect(root(fixture).querySelector('.tk-more')).toBeNull();
    });

    it('keeps the list and shows a message when Load more fails', () => {
      const fixture = loaded([summary('a1')], true);
      click(fixture, '.tk-more');
      fail(fixture, get(LIST(2)), 500);
      expect(text(fixture, '.tk-more-error')).toContain('Could not load more tickets.');
      expect(fixture.componentInstance.tickets().map(ticket => ticket.id)).toEqual(['a1']);
      expect(root(fixture).querySelector('.tk-more')).not.toBeNull();
    });

    it('Refresh reloads the list and the open ticket (no polling)', () => {
      const fixture = opened();
      click(fixture, '.tk-refresh');
      answer(fixture, get(LIST()), { success: true, page: 1, hasMore: false, tickets: [summary('a1', { status: 'answered' })] });
      answer(fixture, get(`${MINE}/a1`), { success: true, ticket: detail('a1', { status: 'answered' }) });
      expect(text(fixture, '.tk-detail')).toContain('Staff replied');
    });
  });

  describe('one ticket', () => {
    it('loads GET /tickets/mine/:id with credentials and shows the conversation, staff as "Staff"', () => {
      const fixture = loaded();
      click(fixture, '.tk-item');
      expect(text(fixture, '.tk-detail')).toContain('Loading…');
      answer(fixture, get(`${MINE}/a1`), { success: true, ticket: detail('a1') });
      const messages = Array.from(root(fixture).querySelectorAll('.tk-msg'));
      expect(messages.map(item => item.querySelector('.tk-author')?.textContent)).toEqual(['You', 'Staff']);
      expect(messages[1].classList).toContain('tk-msg-staff');
      expect(text(fixture, '.tk-detail')).toContain('#A1');
      expect(text(fixture, '.tk-detail')).toContain('Staff answer for a1');
    });

    it('shows the server error with Retry, and Retry asks again', () => {
      const fixture = loaded();
      click(fixture, '.tk-item');
      fail(fixture, get(`${MINE}/a1`), 404, 'Ticket not found.');
      expect(text(fixture, '.tk-detail-error')).toContain('Ticket not found.');
      click(fixture, '.tk-detail-retry');
      answer(fixture, get(`${MINE}/a1`), { success: true, ticket: detail('a1') });
      expect(root(fixture).querySelector('.tk-detail-error')).toBeNull();
      expect(text(fixture, '.tk-detail')).toContain('First message of a1');
    });

    it('ignores a late answer for the ticket you left: switching cancels it and shows only the new one', () => {
      const fixture = loaded();
      const page = fixture.componentInstance;
      page.openTicket('a1');
      const first = get(`${MINE}/a1`);
      page.openTicket('b2');
      fixture.detectChanges();
      const second = get(`${MINE}/b2`);
      answer(fixture, second, { success: true, ticket: detail('b2') });
      // Even if the old answer still arrived, it must not replace the open ticket.
      if (!first.cancelled) answer(fixture, first, { success: true, ticket: detail('a1') });
      expect(first.cancelled).toBe(true);
      expect(page.detail()?.id).toBe('b2');
      expect(text(fixture, '.tk-detail')).toContain('First message of b2');
      expect(text(fixture, '.tk-detail')).not.toContain('a1');
    });

    it('renders ticket text as plain text with white-space: pre-wrap, never as HTML', () => {
      const evil = '<img src=x onerror="alert(1)"><b>bold</b>\nsecond line';
      const fixture = opened(detail('a1', { subject: evil, messages: [{ id: 'm1', fromStaff: true, body: evil, createdAt: '2026-12-01T10:00:00.000Z' }] }));
      const body = root(fixture).querySelector('.tk-body')!;
      expect(body.textContent).toBe(evil);
      expect(text(fixture, '.tk-detail-subject')).toBe(evil);
      expect(root(fixture).querySelector('.tk-detail img, .tk-detail b')).toBeNull();
      expect(getComputedStyle(body).whiteSpace).toBe('pre-wrap');
    });
  });

  describe('a new ticket', () => {
    it('sends nothing while the subject or the first message is outside the server limits, and says why', () => {
      const fixture = loaded();
      openComposer(fixture);
      for (const [subject, message] of [['ab', VALID_MESSAGE], ['x'.repeat(121), VALID_MESSAGE], ['Lost car', 'too short'], ['Lost car', 'x'.repeat(2001)], ['  ab  ', '   ' + 'y'.repeat(19) + '   ']]) {
        fillForm(fixture, subject, message);
        submit(fixture);
        http.expectNone(MINE);
      }
      expect(text(fixture, '.tk-subject-error')).toContain('The subject must be 3 to 120 characters.');
      expect(text(fixture, '.tk-message-error')).toContain('The message must be 20 to 2000 characters.');
    });

    it('sends POST /tickets/mine with the trimmed fields and credentials, then reloads the list and opens the new ticket', () => {
      const fixture = loaded();
      openComposer(fixture);
      fillForm(fixture, '  Lost car  ', '  ' + VALID_MESSAGE + '  ');
      submit(fixture);
      const request = http.expectOne(MINE);
      expect(request.request.method).toBe('POST');
      expect(request.request.withCredentials).toBe(true);
      expect(request.request.body).toEqual({ subject: 'Lost car', category: 'bug', message: VALID_MESSAGE });
      answer(fixture, request, { success: true, id: 'n9' });
      answer(fixture, get(LIST()), { success: true, page: 1, hasMore: false, tickets: [summary('n9')] });
      answer(fixture, get(`${MINE}/n9`), { success: true, ticket: detail('n9') });
      expect(root(fixture).querySelector('.tk-form')).toBeNull();
      expect(text(fixture, '.tk-detail')).toContain('First message of n9');
    });

    it('sends only once while the request is in flight (sendOnce)', () => {
      const fixture = loaded();
      openComposer(fixture);
      fillForm(fixture, 'Lost car', VALID_MESSAGE);
      submit(fixture);
      expect(root(fixture).querySelector<HTMLButtonElement>('.tk-submit')!.disabled).toBe(true);
      fixture.componentInstance.createTicket();
      fixture.componentInstance.createTicket();
      const request = http.expectOne(MINE);
      fail(fixture, request, 500);
      expect(root(fixture).querySelector<HTMLButtonElement>('.tk-submit')!.disabled).toBe(false);
    });

    it('shows the server message for the open-ticket cap (409) and the rate limit (429)', () => {
      const fixture = loaded();
      openComposer(fixture);
      fillForm(fixture, 'Lost car', VALID_MESSAGE);
      submit(fixture);
      fail(fixture, http.expectOne(MINE), 409, 'You can have at most 3 open tickets. Close one before opening another.');
      expect(text(fixture, '.tk-create-error')).toBe('You can have at most 3 open tickets. Close one before opening another.');
      submit(fixture);
      fail(fixture, http.expectOne(MINE), 429, 'Too many requests. Please try again later.');
      expect(text(fixture, '.tk-create-error')).toBe('Too many requests. Please try again later.');
      expect(root(fixture).querySelector('.tk-form')).not.toBeNull();
    });
  });

  describe('reply and close', () => {
    it('sends nothing for an empty or too long reply', () => {
      const fixture = opened();
      for (const value of ['   ', 'x'.repeat(2001)]) {
        type(fixture, '.tk-reply-text', value);
        click(fixture, '.tk-send-reply');
        http.expectNone(`${MINE}/a1/replies`);
      }
      expect(text(fixture, '.tk-reply-error')).toContain('The reply must be 1 to 2000 characters.');
    });

    it('sends POST /replies once (sendOnce), trimmed and with credentials, then reloads the list and the ticket', () => {
      const fixture = opened();
      type(fixture, '.tk-reply-text', '  Thanks!  ');
      click(fixture, '.tk-send-reply');
      fixture.componentInstance.sendReply();
      const request = http.expectOne(`${MINE}/a1/replies`);
      expect(request.request.method).toBe('POST');
      expect(request.request.withCredentials).toBe(true);
      expect(request.request.body).toEqual({ message: 'Thanks!' });
      answer(fixture, request, { success: true });
      answer(fixture, get(LIST()), { success: true, page: 1, hasMore: false, tickets: [summary('a1')] });
      answer(fixture, get(`${MINE}/a1`), { success: true, ticket: detail('a1') });
      expect(fixture.componentInstance.reply()).toBe('');
    });

    it('shows the server message when the reply is refused (409 closed, 409 message cap, 429)', () => {
      const fixture = opened();
      for (const [status, message] of [[409, 'This ticket is closed.'], [409, 'This ticket has reached the limit of 100 messages. Open a new ticket.'], [429, 'Too many requests. Please try again later.']] as const) {
        type(fixture, '.tk-reply-text', 'Hello');
        click(fixture, '.tk-send-reply');
        fail(fixture, http.expectOne(`${MINE}/a1/replies`), status, message);
        expect(text(fixture, '.tk-action-error')).toBe(message);
      }
    });

    it('asks for confirmation before Close, sends POST /close once, then reloads', () => {
      const fixture = opened();
      click(fixture, '.tk-close');
      http.expectNone(`${MINE}/a1/close`);
      expect(modal.modal()?.message).toContain('#A1');
      modal.confirm();
      fixture.componentInstance.confirmClose(); // a second click while closing does nothing
      const request = http.expectOne(`${MINE}/a1/close`);
      expect(request.request.method).toBe('POST');
      expect(request.request.withCredentials).toBe(true);
      expect(request.request.body).toEqual({});
      answer(fixture, request, { success: true });
      answer(fixture, get(LIST()), { success: true, page: 1, hasMore: false, tickets: [summary('a1', { status: 'closed' })] });
      answer(fixture, get(`${MINE}/a1`), { success: true, ticket: detail('a1', { status: 'closed', closedAt: '2026-12-03T10:00:00.000Z' }) });
      expect(root(fixture).querySelector('.tk-reply-text')).toBeNull();
      expect(root(fixture).querySelector('.tk-close')).toBeNull();
      expect(text(fixture, '.tk-closed-note')).toContain('This ticket is closed.');
    });

    it('sends nothing when the Close confirmation is cancelled', () => {
      const fixture = opened();
      click(fixture, '.tk-close');
      modal.close();
      http.expectNone(`${MINE}/a1/close`);
    });
  });

  it('shows its labels in Arabic', () => {
    TestBed.inject(LanguageService).setLanguage('ar');
    const fixture = opened(detail('a1', { status: 'answered' }));
    const all = text(fixture);
    for (const label of ['تذاكري', 'تحديث', 'تذكرة جديدة', 'تمت الإجابة', 'ردّ الطاقم', 'الطاقم', 'أنت', 'إرسال الرد', 'إغلاق التذكرة']) expect(all).toContain(label);
    openComposer(fixture);
    submit(fixture);
    expect(text(fixture, '.tk-subject-error')).toContain('يجب أن يكون الموضوع بين 3 و120 حرفاً.');
    expect(text(fixture, '.tk-category')).toContain('بلاغ عن خلل');
  });
});
