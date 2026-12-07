import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { DemoModalData, DemoModalService } from '../../../../core/ui/demo-modal.service';
import { ManageRights, NewsAdminPage } from './news-admin-page';

const article = { id: 'n1', slug: 'patch-notes', title: 'Patch notes', summary: 'What changed.', content: 'Full text.', category: 'event', coverImage: '', publishedAt: '2026-12-05T10:00:00.000Z', author: 'Staff', status: 'published' };
const announcement = { id: 'a1', title: 'Server restart', message: 'Restart at 20:00.', active: true, startDate: '', endDate: '', showOnHome: true, dismissible: true };
const NEWS = `${API_URL}/news/manage`;
const NOTICES = `${API_URL}/announcements/manage`;
const ALL: ManageRights = { create: true, edit: true, delete: true, publish: true };
const NONE: ManageRights = { create: false, edit: false, delete: false, publish: false };
// What the server sends by default (default-permissions.ts): Owner and Supervisor manage news and announcements, Admin only views.
const rightsFor = (role: string) => (['Owner', 'Supervisor'].includes(role) ? ALL : NONE);

describe('NewsAdminPage', () => {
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

  // The page asks for the news and the announcements; each answer also says what the user may do (can).
  const create = (role: string, newsCan = rightsFor(role), announcementsCan = rightsFor(role)) => {
    const fixture = TestBed.createComponent(NewsAdminPage);
    for (const url of [NEWS, NOTICES]) {
      const request = http.expectOne(url);
      expect(request.request.method).toBe('GET');
      expect(request.request.withCredentials).toBe(true);
      request.flush(url === NEWS ? { articles: [article], can: newsCan } : { announcements: [announcement], can: announcementsCan });
    }
    fixture.detectChanges();
    return fixture;
  };
  const lastModal = () => open.mock.calls[open.mock.calls.length - 1][0] as DemoModalData;
  const newsForm = { title: '  New season  ', summary: ' Big update. ', content: ' Everything that changed. ', category: 'Event', coverImage: '', author: 'Staff', publicationDate: '2026-12-03', status: 'Published' };

  it('loads the news and the announcements with credentials on creation', () => {
    const fixture = create('Owner');
    const page = fixture.componentInstance;
    expect(page.realNews().map(item => [item.id, item.category, item.status])).toEqual([['n1', 'Event', 'Published']]);
    expect(page.realAnnouncements().map(item => item.id)).toEqual(['a1']);
    expect(fixture.nativeElement.textContent).toContain('Patch notes');
    expect(fixture.nativeElement.textContent).toContain('Server restart');
  });

  it('shows the error message when the news cannot be loaded, and an empty list when the announcements cannot', () => {
    const fixture = TestBed.createComponent(NewsAdminPage);
    http.expectOne(NEWS).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    http.expectOne(NOTICES).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith({ title: 'Could not load news', message: 'Log in with Discord again and refresh the page.', tone: 'warning' });
    expect(fixture.componentInstance.realAnnouncements()).toEqual([]);
  });

  it('creates an article with POST /news (trimmed text, lowercase category and status), then reloads', () => {
    const page = create('Supervisor').componentInstance;
    page.openNewsEditor();
    page.newsForm.setValue(newsForm);
    page.saveNews();
    const request = http.expectOne(`${API_URL}/news`);
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ title: 'New season', summary: 'Big update.', content: 'Everything that changed.', category: 'event', coverImage: '', status: 'published' });
    request.flush({}, { status: 201, statusText: 'Created' });
    http.expectOne(NEWS).flush({ articles: [article], can: ALL });
    expect(page.selectedNews()).toBeNull();
    expect(lastModal()).toEqual({ title: 'News article saved', message: 'The article is published.', tone: 'success' });
  });

  it('edits an article with PATCH /news/:id and shows the server message on an error', () => {
    const page = create('Owner').componentInstance;
    page.openNewsEditor(page.realNews()[0]);
    page.newsForm.controls.status.setValue('Draft');
    page.saveNews();
    const request = http.expectOne(`${API_URL}/news/n1`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body.status).toBe('draft');
    request.flush({ success: false, message: 'You do not have permission to change published articles.' }, { status: 403, statusText: 'Forbidden' });
    expect(lastModal()).toEqual({ title: 'Article not saved', message: 'You do not have permission to change published articles.', tone: 'warning' });
  });

  it('sends nothing for an incomplete article', () => {
    const page = create('Owner').componentInstance;
    page.openNewsEditor();
    page.newsForm.setValue({ ...newsForm, title: '' });
    page.saveNews();
    http.expectNone(`${API_URL}/news`);
  });

  it('deletes an article only after the confirmation, then reloads; shows the server message on an error', () => {
    const page = create('Owner').componentInstance;
    const loaded = page.realNews()[0];
    page.requestDeleteNews(loaded);
    http.expectNone(`${API_URL}/news/n1`);
    expect(lastModal().confirmLabel).toBe('Delete');
    lastModal().onConfirm!();
    const request = http.expectOne(`${API_URL}/news/n1`);
    expect(request.request.method).toBe('DELETE');
    request.flush({});
    http.expectOne(NEWS).flush({ articles: [], can: ALL });
    expect(lastModal()).toEqual({ title: 'Article deleted', message: 'The article was deleted.', tone: 'success' });
    page.requestDeleteNews({ ...loaded, id: 'n2', title: 'Old' });
    lastModal().onConfirm!();
    http.expectOne(`${API_URL}/news/n2`).flush({ message: 'Article not found.' }, { status: 404, statusText: 'Not Found' });
    expect(lastModal()).toEqual({ title: 'Article not deleted', message: 'Article not found.', tone: 'warning' });
  });

  it('creates and edits announcements with POST and PATCH /announcements, then reloads', () => {
    const page = create('Owner').componentInstance;
    page.openAnnouncementEditor();
    page.announcementForm.setValue({ title: ' Event night ', message: ' Join us at 21:00. ', active: false, startDate: '2026-12-10', endDate: '', showOnHome: true, dismissible: false });
    page.saveAnnouncement();
    const created = http.expectOne(`${API_URL}/announcements`);
    expect(created.request.method).toBe('POST');
    expect(created.request.body).toEqual({ title: 'Event night', message: 'Join us at 21:00.', active: false, showOnHome: true, dismissible: false, startDate: '2026-12-10', endDate: '' });
    created.flush({}, { status: 201, statusText: 'Created' });
    http.expectOne(NOTICES).flush({ announcements: [announcement], can: ALL });
    expect(lastModal()).toEqual({ title: 'Announcement saved', message: 'The announcement was saved but is not active.', tone: 'success' });
    page.openAnnouncementEditor(announcement);
    page.saveAnnouncement();
    const edited = http.expectOne(`${API_URL}/announcements/a1`);
    expect(edited.request.method).toBe('PATCH');
    edited.flush({ success: false, message: 'Title (3-100) and message (5-500) are required. Dates must be valid and the end date cannot be before the start date.' }, { status: 400, statusText: 'Bad Request' });
    expect(lastModal()).toEqual({ title: 'Announcement not saved', message: 'Title (3-100) and message (5-500) are required. Dates must be valid and the end date cannot be before the start date.', tone: 'warning' });
  });

  it('deletes an announcement only after the confirmation, then reloads', () => {
    const page = create('Supervisor').componentInstance;
    page.requestDeleteAnnouncement(announcement);
    http.expectNone(`${API_URL}/announcements/a1`);
    lastModal().onConfirm!();
    const request = http.expectOne(`${API_URL}/announcements/a1`);
    expect(request.request.method).toBe('DELETE');
    request.flush({});
    http.expectOne(NOTICES).flush({ announcements: [], can: ALL });
    expect(lastModal()).toEqual({ title: 'Announcement deleted', message: 'The announcement was deleted.', tone: 'success' });
  });

  it('gives Admin read-only access: no edit buttons and no write request', () => {
    const fixture = create('Admin');
    const page = fixture.componentInstance;
    expect(page.newsCan()).toEqual(NONE);
    expect(page.announcementsCan()).toEqual(NONE);
    expect(fixture.nativeElement.textContent).not.toContain('Create article');
    page.openNewsEditor();
    page.newsForm.setValue(newsForm);
    page.saveNews();
    page.openAnnouncementEditor(announcement);
    page.saveAnnouncement();
    const calls = open.mock.calls.length;
    page.requestDeleteNews(page.realNews()[0]);
    page.requestDeleteAnnouncement(announcement);
    expect(open.mock.calls.length).toBe(calls);
    http.expectNone(`${API_URL}/news`);
    http.expectNone(`${API_URL}/announcements/a1`);
  });

  it('saves an article once only: a second click while the request is in flight sends nothing, and the user can retry after an error', () => {
    const page = create('Owner').componentInstance;
    page.openNewsEditor();
    page.newsForm.setValue(newsForm);
    page.saveNews();
    page.saveNews();
    expect(page.sending()).toBe(true);
    const calls = open.mock.calls.length;
    page.requestDeleteAnnouncement(announcement); // one write at a time on this page
    expect(open.mock.calls.length).toBe(calls);
    http.expectOne(`${API_URL}/news`).flush({ success: false, message: 'You do not have permission to publish articles.' }, { status: 403, statusText: 'Forbidden' });
    expect(page.sending()).toBe(false);
    expect(lastModal()).toEqual({ title: 'Article not saved', message: 'You do not have permission to publish articles.', tone: 'warning' });
    page.saveNews();
    http.expectOne(`${API_URL}/news`).flush({}, { status: 201, statusText: 'Created' });
    http.expectOne(NEWS).flush({ articles: [article], can: ALL });
    expect(lastModal().title).toBe('News article saved');
  });

  it('deletes an article once only: a second click while the request is in flight sends nothing', () => {
    const page = create('Owner').componentInstance;
    page.requestDeleteNews(page.realNews()[0]);
    const confirm = lastModal().onConfirm!;
    confirm();
    const calls = open.mock.calls.length;
    page.requestDeleteNews(page.realNews()[0]);
    confirm();
    expect(open.mock.calls.length).toBe(calls);
    http.expectOne(`${API_URL}/news/n1`).flush({ success: false, message: 'Article not found.' }, { status: 404, statusText: 'Not Found' });
    expect(page.sending()).toBe(false);
    expect(lastModal()).toEqual({ title: 'Article not deleted', message: 'Article not found.', tone: 'warning' });
  });

  it('saves an announcement once only: a second click while the request is in flight sends nothing', () => {
    const page = create('Owner').componentInstance;
    page.openAnnouncementEditor(announcement);
    page.saveAnnouncement();
    page.saveAnnouncement();
    expect(page.sending()).toBe(true);
    http.expectOne(`${API_URL}/announcements/a1`).flush({ success: false, message: 'Title (3-100) and message (5-500) are required. Dates must be valid and the end date cannot be before the start date.' }, { status: 400, statusText: 'Bad Request' });
    expect(page.sending()).toBe(false);
    expect(lastModal()).toEqual({ title: 'Announcement not saved', message: 'Title (3-100) and message (5-500) are required. Dates must be valid and the end date cannot be before the start date.', tone: 'warning' });
  });

  it('deletes an announcement once only: a second click while the request is in flight sends nothing', () => {
    const page = create('Owner').componentInstance;
    page.requestDeleteAnnouncement(announcement);
    const confirm = lastModal().onConfirm!;
    confirm();
    const calls = open.mock.calls.length;
    page.requestDeleteAnnouncement(announcement);
    confirm();
    expect(open.mock.calls.length).toBe(calls);
    http.expectOne(`${API_URL}/announcements/a1`).flush({ success: false, message: 'Announcement not found.' }, { status: 404, statusText: 'Not Found' });
    expect(page.sending()).toBe(false);
    expect(lastModal()).toEqual({ title: 'Announcement not deleted', message: 'Announcement not found.', tone: 'warning' });
  });

  it('hints at an https:// link for the cover image, the only kind the backend accepts', () => {
    const fixture = create('Owner');
    fixture.componentInstance.openNewsEditor();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[formControlName="coverImage"]').getAttribute('placeholder')).toBe('https://');
  });

  describe('buttons follow the rights sent by the server (can)', () => {
    const texts = (element: HTMLElement, selector: string) => [...element.querySelectorAll(selector)].map(item => item.textContent!.trim());

    it('reads can from both lists', () => {
      const newsRights = { create: true, edit: false, delete: true, publish: false };
      const noticeRights = { create: false, edit: true, delete: false, publish: true };
      const page = create('Supervisor', newsRights, noticeRights).componentInstance;
      expect(page.newsCan()).toEqual(newsRights);
      expect(page.announcementsCan()).toEqual(noticeRights);
    });

    it('shows each news button only with its own right: Edit without Delete or Create', () => {
      const fixture = create('Supervisor', { create: false, edit: true, delete: false, publish: false }, NONE);
      const element = (fixture.nativeElement as HTMLElement);
      expect(element.querySelector('.admin-actions .btn')).toBeNull(); // no Create article, no Create announcement
      expect(texts(element, '.news-admin-panel tbody .table-action')).toEqual(['Edit']);
      const page = fixture.componentInstance;
      page.requestDeleteNews(page.realNews()[0]);
      expect(open).not.toHaveBeenCalled();
      page.openNewsEditor(); // a new article needs the create right
      page.newsForm.setValue(newsForm);
      page.saveNews();
      http.expectNone(`${API_URL}/news`);
      page.openNewsEditor(page.realNews()[0]); // editing an existing one is allowed
      page.newsForm.setValue(newsForm);
      page.saveNews();
      http.expectOne(`${API_URL}/news/n1`).flush({});
      http.expectOne(NEWS).flush({ articles: [article], can: { create: false, edit: true, delete: false, publish: false } });
    });

    it('shows Delete without Edit, and Read only when the user can do neither', () => {
      const deleteOnly = create('Supervisor', { create: false, edit: false, delete: true, publish: false }, NONE);
      expect(texts(deleteOnly.nativeElement, '.news-admin-panel tbody .table-action')).toEqual(['Delete']);
      deleteOnly.componentInstance.newsCan.set(NONE);
      deleteOnly.detectChanges();
      expect(texts(deleteOnly.nativeElement, '.news-admin-panel tbody .table-action')).toEqual([]);
      expect(deleteOnly.nativeElement.querySelector('.news-admin-panel tbody').textContent).toContain('Read only');
    });

    it('shows each announcement button only with its own right: Create and Delete without Edit', () => {
      const fixture = create('Supervisor', NONE, { create: true, edit: false, delete: true, publish: false });
      const element = (fixture.nativeElement as HTMLElement);
      expect(texts(element, '.admin-actions .btn')).toEqual(['Create announcement']);
      expect(element.textContent).not.toContain('Create article');
      const page = fixture.componentInstance;
      page.openAnnouncementEditor(announcement); // changing an existing one needs the edit right
      page.saveAnnouncement();
      http.expectNone(`${API_URL}/announcements/a1`);
      page.openAnnouncementEditor();
      page.announcementForm.setValue({ title: ' Event night ', message: ' Join us at 21:00. ', active: false, startDate: '', endDate: '', showOnHome: true, dismissible: true });
      page.saveAnnouncement();
      http.expectOne(`${API_URL}/announcements`).flush({}, { status: 201, statusText: 'Created' });
      http.expectOne(NOTICES).flush({ announcements: [announcement], can: { create: true, edit: false, delete: true, publish: false } });
      page.requestDeleteAnnouncement(announcement);
      expect(lastModal().confirmLabel).toBe('Delete');
    });

    it('allows nothing when the lists cannot be loaded', () => {
      const fixture = TestBed.createComponent(NewsAdminPage);
      http.expectOne(NEWS).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
      http.expectOne(NOTICES).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
      fixture.detectChanges();
      const page = fixture.componentInstance;
      expect(page.newsCan()).toEqual(NONE);
      expect(page.announcementsCan()).toEqual(NONE);
      expect(fixture.nativeElement.querySelector('.admin-actions')).toBeNull();
    });

    it('takes the rights away again when a reload fails', () => {
      const page = create('Owner').componentInstance;
      page.requestDeleteNews(page.realNews()[0]);
      lastModal().onConfirm!();
      http.expectOne(`${API_URL}/news/n1`).flush({});
      http.expectOne(NEWS).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
      expect(page.newsCan()).toEqual(NONE);
      expect(page.announcementsCan()).toEqual(ALL); // the announcements list was not reloaded
    });
  });
});
