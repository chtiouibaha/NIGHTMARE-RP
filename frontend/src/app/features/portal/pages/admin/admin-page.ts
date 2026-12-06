import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { AdminPageKey, DemoAuthService } from '../../../../core/auth/demo-auth.service';
import { SessionService } from '../../../../core/auth/session.service';
import { API_URL } from '../../../../core/config/api';
import { DEMO_MODE, REAL_ADMIN_PATHS } from '../../../../core/config/demo-mode';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';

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

  private readonly allAdminLinks = [
    ['/admin/players', 'Players', 'Manage citizen accounts', 'users', 'players'],
    ['/admin/applications', 'Whitelist', 'Review applications', 'clipboard-check', 'applications'],
    ['/admin/bans', 'Bans', 'Moderation records', 'shield', 'bans'],
    ['/admin/roles', 'Discord roles', 'Role mappings', 'users-round', 'roles'],
    ['/admin/shop', 'Shop', 'Products and catalogue', 'shopping-bag', 'shop-admin'],
    ['/admin/vehicles', 'Vehicles', 'Vehicle catalogue', 'car-front', 'vehicles'],
    ['/admin/businesses', 'Businesses', 'Business directory', 'store', 'businesses'],
    ['/admin/houses', 'Houses', 'Property records', 'house', 'houses'],
    ['/admin/announcements', 'Announcements', 'Community updates', 'megaphone', 'announcements'],
    ['/admin/audit', 'Audit logs', 'Administrative activity', 'history', 'audit'],
    ['/admin/tickets', 'Support tickets', 'Player support conversations', 'ticket', 'tickets'],
    ['/admin/fivem', 'FiveM server', 'Demo server management', 'server', 'fivem'],
    ['/admin/analytics', 'Analytics', 'Reports and insights', 'chart', 'analytics'],
    ['/admin/integrations', 'Integrations', 'Service connection status', 'plug', 'integrations']
  ];

  get adminLinks() {
    const realStaff = ['Owner', 'Admin', 'Supervisor', 'Moderator'].includes(this.session.user()?.role ?? '');
    if (!DEMO_MODE) return realStaff ? this.allAdminLinks.filter(link => REAL_ADMIN_PATHS.includes(link[0])) : [];
    return this.allAdminLinks.filter(link => realStaff || this.auth.canAccessAdminPage(link[4] as AdminPageKey));
  }
}
