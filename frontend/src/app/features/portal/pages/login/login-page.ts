import { Component, inject, signal } from '@angular/core';
import { API_URL } from '../../../../core/config/api';
import { DEMO_MODE } from '../../../../core/config/demo-mode';
import { LanguageService } from '../../../../core/i18n/language.service';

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

  readonly discordLoginUrl = `${API_URL}/auth/discord`;
  // The four preview buttons only exist in development (DEMO_MODE). A production build never shows them.
  readonly demoMode = DEMO_MODE;
  readonly authState = signal<'idle' | 'loading' | 'error' | 'denied' | 'unverified'>('idle');

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  setAuthState(state: 'loading' | 'error' | 'denied' | 'unverified'): void {
    this.authState.set(state);
  }
}
