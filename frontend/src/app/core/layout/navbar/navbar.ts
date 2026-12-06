
import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../i18n/language.service';
import { DemoAccount, DemoAuthService } from '../../auth/demo-auth.service';
import { DemoModalService } from '../../ui/demo-modal.service';
import { DemoStore } from '../../data/demo-store';
import { DEMO_MODE } from '../../config/demo-mode';
import { SessionService } from '../../auth/session.service';

@Component({
  selector: 'nr-navbar',
  standalone: true,
  imports: [DatePipe, TranslocoPipe, RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss'
})
export class Navbar {
  readonly languageService = inject(LanguageService);
  readonly auth = inject(DemoAuthService);
  readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly modal = inject(DemoModalService);
  readonly store = inject(DemoStore);

  readonly demoMode = DEMO_MODE;
  readonly mobileMenuOpen = signal(false);
  readonly testAccountsOpen = signal(false);
  readonly accountMenuOpen = signal(false);
  readonly notificationMenuOpen = signal(false);
  readonly unreadNotifications = computed(() => this.store.getVisibleNotifications().filter(item => !item.read));

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update(value => !value);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  toggleAccountMenu(): void { this.accountMenuOpen.update(open => !open); }
  markNotificationRead(id: string): void { this.store.markNotificationRead(id); }

  toggleLanguage(): void {
    this.languageService.toggleLanguage();
  }

  toggleTestAccounts(): void { this.testAccountsOpen.update(open => !open); }

  selectTestAccount(account: DemoAccount): void {
    this.auth.login(account);
    this.testAccountsOpen.set(false);
    this.accountMenuOpen.set(false);
    this.closeMobileMenu();
    const destination = ['Owner', 'Admin', 'Supervisor', 'Moderator'].includes(account.role)
      ? '/admin'
      : account.whitelist ? '/hub' : '/whitelist';
    void this.router.navigateByUrl(destination);
  }

  async copyLocalToken(): Promise<void> {
    const token = this.auth.token();
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      this.modal.open({ title: 'Local token copied', message: 'The unsigned preview token is now on your clipboard. It is for local UI testing only and must never be used as a production credential.', tone: 'success' });
    } catch {
      this.modal.open({ title: 'Local token storage', message: 'Clipboard access is unavailable. The token is stored in localStorage under the key nightmare-rp.local-demo-token.', tone: 'info' });
    }
  }

  logoutDemo(): void {
    this.auth.logout();
    this.testAccountsOpen.set(false);
    this.accountMenuOpen.set(false);
    void this.router.navigateByUrl('/');
  }
}
