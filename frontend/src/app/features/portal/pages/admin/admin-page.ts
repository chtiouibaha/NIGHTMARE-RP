import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { DemoAuthService } from '../../../../core/auth/demo-auth.service';
import { SessionService } from '../../../../core/auth/session.service';
import { API_URL } from '../../../../core/config/api';
import { DEMO_MODE } from '../../../../core/config/demo-mode';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { AdminLink, adminLinksFor } from './admin-links';

// Admin dashboard (/admin). Moved out of PortalPage; same stats request, same links, same template and styles.
// Which links show is only a menu: the backend and the route guards still decide access to each page.
@Component({
  selector: 'nr-admin-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.scss'
})
export class AdminPage {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);
  private readonly auth = inject(DemoAuthService);
  readonly session = inject(SessionService);

  readonly dashboardStats = signal({ players: 0, whitelisted: 0, pendingApplications: 0, suspendedAccounts: 0 });

  constructor() {
    this.loadDashboard();
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  private loadDashboard(): void {
    this.http
      .get<{ stats: { players: number; whitelisted: number; pendingApplications: number; suspendedAccounts: number } }>(`${API_URL}/dashboard/stats`, { withCredentials: true })
      .subscribe({
        next: response => this.dashboardStats.set(response.stats),
        error: () => this.modal.open({ title: 'Could not load the dashboard', message: 'Log in with Discord again and refresh the page.', tone: 'warning' })
      });
  }

  // A field (not the constant) so a test can render the production menu.
  demoMode = DEMO_MODE;

  get adminLinks(): AdminLink[] {
    const realStaff = ['Owner', 'Admin', 'Supervisor', 'Moderator'].includes(this.session.user()?.role ?? '');
    return adminLinksFor(this.demoMode, realStaff, key => this.auth.canAccessAdminPage(key));
  }
}
