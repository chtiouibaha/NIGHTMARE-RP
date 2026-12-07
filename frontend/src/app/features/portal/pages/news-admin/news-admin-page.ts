import { Component, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DemoAuthService } from '../../../../core/auth/demo-auth.service';
import { API_URL } from '../../../../core/config/api';
import { DemoAnnouncement, DemoNewsArticle } from '../../../../core/data/demo-store';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { sendOnce } from '../../../../core/ui/send-once';
import { PublicArticle } from '../news/public-article';

// News and homepage announcements admin (/admin/announcements). Moved out of PortalPage; same requests, same template and styles.
// The buttons follow newsCan and announcementsCan, sent by the server with each list; the server checks again on every write.
// What the user may do, as GET /news/manage and GET /announcements/manage send it.
export interface ManageRights { create: boolean; edit: boolean; delete: boolean; publish: boolean; }
const NO_RIGHTS: ManageRights = { create: false, edit: false, delete: false, publish: false };

@Component({
  selector: 'nr-news-admin-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './news-admin-page.html',
  styleUrl: './news-admin-page.scss'
})
export class NewsAdminPage {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);
  private readonly auth = inject(DemoAuthService);

  // Nothing is allowed until the server says so (and nothing if a list cannot be loaded).
  readonly newsCan = signal<ManageRights>(NO_RIGHTS);
  readonly announcementsCan = signal<ManageRights>(NO_RIGHTS);
  readonly realNews = signal<DemoNewsArticle[]>([]);
  // True while a write (save, delete, decision) is in flight: a second click sends nothing.
  readonly sending = signal(false);
  readonly realAnnouncements = signal<DemoAnnouncement[]>([]);
  readonly selectedNews = signal<DemoNewsArticle | null>(null);
  readonly newsEditorMode = signal<'create' | 'edit'>('create');
  readonly newsPreview = signal(false);
  readonly selectedAnnouncement = signal<DemoAnnouncement | null>(null);
  readonly newsForm = this.fb.group({ title: ['', Validators.required], summary: ['', Validators.required], content: ['', Validators.required], category: ['Update', Validators.required], coverImage: [''], author: ['Nightmare Owner', Validators.required], publicationDate: ['2026-12-03', Validators.required], status: ['Draft', Validators.required] });
  readonly announcementForm = this.fb.group({ title: ['', Validators.required], message: ['', Validators.required], active: [true], startDate: [''], endDate: [''], showOnHome: [true], dismissible: [true] });

  constructor() {
    this.loadManageNews();
    this.loadManageAnnouncements();
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  openNewsEditor(article?: DemoNewsArticle): void {
    this.newsEditorMode.set(article ? 'edit' : 'create');
    this.newsPreview.set(false);
    this.selectedNews.set(article ?? { id: 'new', slug: '', title: '', summary: '', content: '', category: 'Update', coverImage: '', author: '', publicationDate: '', status: 'Draft', date: '', description: '' });
    this.newsForm.reset(article ? { title: article.title, summary: article.summary, content: article.content, category: article.category, coverImage: article.coverImage, author: article.author, publicationDate: article.publicationDate, status: article.status } : { title: '', summary: '', content: '', category: 'Update', coverImage: '', author: this.auth.currentAccount()?.name ?? 'Nightmare Owner', publicationDate: '2026-12-03', status: 'Draft' });
  }
  closeNewsEditor(): void { this.selectedNews.set(null); this.newsPreview.set(false); }
  toggleNewsPreview(): void { this.newsPreview.update(value => !value); }
  saveNews(): void {
    this.newsForm.markAllAsTouched();
    if (!['title', 'summary', 'content', 'category', 'status'].every(key => this.newsForm.get(key)?.valid)) return;
    const value = this.newsForm.getRawValue();
    const body = {
      title: (value.title ?? '').trim(),
      summary: (value.summary ?? '').trim(),
      content: (value.content ?? '').trim(),
      category: String(value.category ?? 'Update').toLowerCase(),
      coverImage: (value.coverImage ?? '').trim(),
      status: String(value.status ?? 'Draft').toLowerCase()
    };
    const editing = this.newsEditorMode() === 'edit' && this.selectedNews() ? this.selectedNews()!.id : null;
    if (editing ? !this.newsCan().edit : !this.newsCan().create) return;
    const request = editing
      ? this.http.patch(`${API_URL}/news/${editing}`, body, { withCredentials: true })
      : this.http.post(`${API_URL}/news`, body, { withCredentials: true });
    sendOnce(this.sending, () => request, {
      next: () => {
        this.closeNewsEditor();
        this.loadManageNews();
        this.modal.open({ title: 'News article saved', message: body.status === 'published' ? 'The article is published.' : 'The article was saved as a draft.', tone: 'success' });
      },
      error: (error: HttpErrorResponse) => this.modal.open({ title: 'Article not saved', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
    });
  }
  requestDeleteNews(article: DemoNewsArticle): void {
    if (this.sending()) return; // a write from this page is still in flight
    if (!this.newsCan().delete) return;
    this.modal.open({
      title: 'Delete news article',
      message: `Delete “${article.title}”? This cannot be undone.`,
      tone: 'warning',
      confirmLabel: 'Delete',
      onConfirm: () => sendOnce(this.sending, () => this.http.delete(`${API_URL}/news/${article.id}`, { withCredentials: true }), {
        next: () => { this.loadManageNews(); this.modal.open({ title: 'Article deleted', message: 'The article was deleted.', tone: 'success' }); },
        error: (error: HttpErrorResponse) => this.modal.open({ title: 'Article not deleted', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
      })
    });
  }
  openAnnouncementEditor(announcement?: DemoAnnouncement): void {
    this.selectedAnnouncement.set(announcement ?? { id: 'new', title: '', message: '', active: true, startDate: '', endDate: '', showOnHome: true, dismissible: true });
    this.announcementForm.reset(announcement ? { title: announcement.title, message: announcement.message, active: announcement.active, startDate: announcement.startDate, endDate: announcement.endDate, showOnHome: announcement.showOnHome, dismissible: announcement.dismissible } : { title: '', message: '', active: true, startDate: '', endDate: '', showOnHome: true, dismissible: true });
  }
  closeAnnouncementEditor(): void { this.selectedAnnouncement.set(null); }
  saveAnnouncement(): void {
    this.announcementForm.markAllAsTouched();
    if (this.announcementForm.invalid) return;
    const value = this.announcementForm.getRawValue();
    const body = { title: (value.title ?? '').trim(), message: (value.message ?? '').trim(), active: !!value.active, showOnHome: !!value.showOnHome, dismissible: !!value.dismissible, startDate: value.startDate ?? '', endDate: value.endDate ?? '' };
    const id = this.selectedAnnouncement()?.id;
    if (id && id !== 'new' ? !this.announcementsCan().edit : !this.announcementsCan().create) return;
    const request = id && id !== 'new'
      ? this.http.patch(`${API_URL}/announcements/${id}`, body, { withCredentials: true })
      : this.http.post(`${API_URL}/announcements`, body, { withCredentials: true });
    sendOnce(this.sending, () => request, {
      next: () => {
        this.closeAnnouncementEditor();
        this.loadManageAnnouncements();
        this.modal.open({ title: 'Announcement saved', message: body.active ? 'The announcement is live on the homepage (within its dates).' : 'The announcement was saved but is not active.', tone: 'success' });
      },
      error: (error: HttpErrorResponse) => this.modal.open({ title: 'Announcement not saved', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
    });
  }
  requestDeleteAnnouncement(announcement: DemoAnnouncement): void {
    if (this.sending()) return; // a write from this page is still in flight
    if (!this.announcementsCan().delete) return;
    this.modal.open({
      title: 'Delete announcement',
      message: `Delete “${announcement.title}”? This cannot be undone.`,
      tone: 'warning',
      confirmLabel: 'Delete',
      onConfirm: () => sendOnce(this.sending, () => this.http.delete(`${API_URL}/announcements/${announcement.id}`, { withCredentials: true }), {
        next: () => { this.loadManageAnnouncements(); this.modal.open({ title: 'Announcement deleted', message: 'The announcement was deleted.', tone: 'success' }); },
        error: (error: HttpErrorResponse) => this.modal.open({ title: 'Announcement not deleted', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
      })
    });
  }

  private loadManageAnnouncements(): void {
    this.http
      .get<{ announcements: DemoAnnouncement[]; can: ManageRights }>(`${API_URL}/announcements/manage`, { withCredentials: true })
      .subscribe({
        next: response => { this.realAnnouncements.set(response.announcements); this.announcementsCan.set(response.can ?? NO_RIGHTS); },
        error: () => { this.realAnnouncements.set([]); this.announcementsCan.set(NO_RIGHTS); }
      });
  }

  private loadManageNews(): void {
    this.http
      .get<{ articles: (PublicArticle & { id: string; status: 'draft' | 'published' })[]; can: ManageRights }>(`${API_URL}/news/manage`, { withCredentials: true })
      .subscribe({
        next: response => { this.newsCan.set(response.can ?? NO_RIGHTS); this.realNews.set(response.articles.map(item => ({
          id: item.id,
          slug: item.slug,
          title: item.title,
          summary: item.summary,
          content: item.content ?? '',
          category: item.category === 'event' ? 'Event' : item.category === 'announcement' ? 'Announcement' : 'Update',
          coverImage: item.coverImage,
          author: item.author,
          publicationDate: item.publishedAt ? item.publishedAt.slice(0, 10) : '—',
          status: item.status === 'published' ? 'Published' : 'Draft',
          date: item.publishedAt ? item.publishedAt.slice(0, 10) : '',
          description: item.summary
        }))); },
        error: () => { this.newsCan.set(NO_RIGHTS); this.modal.open({ title: 'Could not load news', message: 'Log in with Discord again and refresh the page.', tone: 'warning' }); }
      });
  }
}
