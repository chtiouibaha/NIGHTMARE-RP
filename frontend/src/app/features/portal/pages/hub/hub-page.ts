import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { SessionService } from '../../../../core/auth/session.service';
import { API_URL } from '../../../../core/config/api';
import { DEMO_MODE } from '../../../../core/config/demo-mode';
import { LanguageService } from '../../../../core/i18n/language.service';

// GET /players/me/hub as the backend sends it: your own data only. No review notes, answers or ban reason.
export interface HubApplication { characterName: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string; reviewedAt: string | null; }
export interface HubBan { type: 'temporary' | 'permanent'; status: 'active' | 'lifted' | 'expired'; startsAt: string; expiresAt: string | null; liftedAt: string | null; }
export interface PlayerHub { account: { createdAt: string }; latestApplication: HubApplication | null; latestBan: HubBan | null; }
// GET /announcements/active (public).
export interface HubAnnouncement { id: string; title: string; message: string; dismissible: boolean; }

// idle: nothing asked (logged out). inactive: the server answered 403 (account not active).
export type HubState = 'idle' | 'loading' | 'loaded' | 'error' | 'inactive';
export type HubView = 'checking' | 'logged-out' | 'inactive' | 'logged-in';

// Player hub (/hub). Real data: the session (GET /auth/me), the hub (GET /players/me/hub) and the live announcements.
// The server decides what is sent; this page only shows it. The demo panels show only in demo mode.
@Component({
  selector: 'nr-hub-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './hub-page.html',
  styleUrl: './hub-page.scss'
})
export class HubPage {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  readonly session = inject(SessionService);

  demoMode = DEMO_MODE;
  // One signal for the hub answer, one for where its request stands.
  readonly hub = signal<PlayerHub | null>(null);
  readonly hubState = signal<HubState>('idle');
  readonly announcements = signal<HubAnnouncement[]>([]);
  readonly announcementsState = signal<'loading' | 'loaded' | 'error'>('loading');
  // True when the hub request answered 401: the login has ended, so the page shows the logged-out view.
  private readonly hubLoggedOut = signal(false);
  // Changes only when the logged-in account changes (not on every /auth/me answer).
  private readonly userId = computed(() => this.session.user()?.id ?? null);

  readonly view = computed<HubView>(() => {
    if (this.session.state() === 'inactive' || this.hubState() === 'inactive') return 'inactive';
    if (this.session.state() === 'loading') return 'checking';
    return this.session.user() && !this.hubLoggedOut() ? 'logged-in' : 'logged-out';
  });
  readonly initials = computed(() => (this.session.user()?.displayName ?? '').trim().slice(0, 2).toUpperCase() || '?');

  // The requests in flight, so a newer load, a logout or leaving the page can cancel them.
  private hubRequest: Subscription | null = null;
  private announcementsRequest: Subscription | null = null;
  // Each hub load gets a number; an answer for an older load is ignored.
  private hubLoad = 0;

  constructor() {
    this.loadAnnouncements();
    // Load the hub when someone is logged in; clear it (and cancel the request) on logout.
    effect(() => {
      const userId = this.userId();
      untracked(() => (userId ? this.loadHub(userId) : this.clearHub()));
    });
    inject(DestroyRef).onDestroy(() => { this.hubRequest?.unsubscribe(); this.announcementsRequest?.unsubscribe(); });
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  retryHub(): void { const userId = this.userId(); if (userId) this.loadHub(userId); }

  loadAnnouncements(): void {
    this.announcementsRequest?.unsubscribe();
    this.announcementsState.set('loading');
    this.announcementsRequest = this.http
      .get<{ announcements: HubAnnouncement[] }>(`${API_URL}/announcements/active`)
      .subscribe({
        next: response => { this.announcements.set(response.announcements ?? []); this.announcementsState.set('loaded'); },
        error: () => { this.announcements.set([]); this.announcementsState.set('error'); }
      });
  }

  private loadHub(userId: string): void {
    this.hubRequest?.unsubscribe();
    const load = ++this.hubLoad;
    this.hub.set(null);
    this.hubLoggedOut.set(false);
    this.hubState.set('loading');
    // An answer counts only if it is for the newest load and the same account is still logged in.
    const current = () => load === this.hubLoad && this.userId() === userId;
    this.hubRequest = this.http
      .get<{ hub: PlayerHub }>(`${API_URL}/players/me/hub`, { withCredentials: true })
      .subscribe({
        next: response => {
          if (!current()) return;
          this.hub.set(response.hub);
          this.hubState.set('loaded');
        },
        error: (error: HttpErrorResponse) => {
          if (!current()) return;
          if (error.status === 401) { this.hubLoggedOut.set(true); this.hubState.set('idle'); }
          else this.hubState.set(error.status === 403 ? 'inactive' : 'error');
        }
      });
  }

  private clearHub(): void {
    this.hubRequest?.unsubscribe();
    this.hubRequest = null;
    this.hubLoad++;
    this.hub.set(null);
    this.hubLoggedOut.set(false);
    this.hubState.set('idle');
  }
}
