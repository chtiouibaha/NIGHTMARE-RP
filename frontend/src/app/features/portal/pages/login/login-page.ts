import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { API_URL } from '../../../../core/config/api';
import { DEMO_MODE } from '../../../../core/config/demo-mode';
import { LanguageService } from '../../../../core/i18n/language.service';
import { LoginMessage, loginMessageFor } from './login-messages';

// Login page (/login). Moved out of PortalPage; same Discord link, same template, same styles.
// The real login is the backend's Discord OAuth redirect behind discordLoginUrl; this page only links to it.
@Component({
  selector: 'nr-login-page',
  standalone: true,
  templateUrl: './login-page.html',
  styleUrl: './login-page.scss'
})
export class LoginPage {
  private readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly discordLoginUrl = `${API_URL}/auth/discord`;
  // The four preview buttons only exist in development (DEMO_MODE). A production build never shows them.
  readonly demoMode = DEMO_MODE;
  readonly authState = signal<'idle' | 'loading' | 'error' | 'denied' | 'unverified'>('idle');
  // The message for a failed Discord login (/login?auth=<result>), or null.
  readonly loginError = signal<LoginMessage | null>(null);

  constructor() {
    const result = this.route.snapshot.queryParamMap.get('auth');
    if (result === null) return;
    // A fixed message only: the raw value from the URL is never shown.
    this.loginError.set(loginMessageFor(result));
    // Remove ?auth= from the address bar, so a refresh or a copied link does not show it again.
    void this.router.navigate([], { relativeTo: this.route, queryParams: { auth: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  setAuthState(state: 'loading' | 'error' | 'denied' | 'unverified'): void {
    this.authState.set(state);
  }
}
