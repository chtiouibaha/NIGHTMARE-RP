import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { DemoAnnouncement, DemoApplication, DemoAuditEvent, DemoBan, DemoNewsArticle, DemoPlayer, DemoStore, DemoTicket, DemoTicketCategory, DemoTicketPriority, DemoTicketStatus, DemoUnbanRequest, PlayerAccountStatus, PlayerWhitelistStatus } from '../../core/data/demo-store';
import { LanguageService } from '../../core/i18n/language.service';
import { AdminPageKey, DemoAuthService, DemoRole, PERMISSION_ACTIONS, PERMISSION_MODULES, PermissionAction, PermissionModule } from '../../core/auth/demo-auth.service';
import { DemoModalService } from '../../core/ui/demo-modal.service';
import { DemoDiscordService } from '../../core/integrations/demo-discord.service';
import { DemoFiveMOnlinePlayer, DemoFiveMResource, DemoFiveMService, DemoFiveMServerEvent, DemoFiveMResourceState } from '../../core/data/demo-fivem.service';
import { AnalyticsRangeKey, DemoAnalyticsService } from '../../core/data/demo-analytics.service';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DEMO_MODE, REAL_ADMIN_PATHS, isRealAdminPath } from '../../core/config/demo-mode';
import { SessionService } from '../../core/auth/session.service';
import { API_URL } from '../../core/config/api';
import { centsToDollars, dollarsToCents, formatPrice } from '../../core/shop/money';
import { PublicShopService, isPurchasable, safeHttpsUrl } from '../../core/shop/public-shop.service';
import { CartService, priceCart } from '../../core/shop/cart.service';
import { PublicArticle } from './pages/news/public-article';
import { NewsPage } from './pages/news/news-page';
import { NewsDetailPage } from './pages/news/news-detail-page';
import { AuditPage } from './pages/audit/audit-page';
import { LoginPage } from './pages/login/login-page';
import { WhitelistPage } from './pages/whitelist/whitelist-page';
import { AdminPage } from './pages/admin/admin-page';
import { ApplicationsPage } from './pages/applications/applications-page';
import { ShopAdminPage } from './pages/shop-admin/shop-admin-page';
import { NewsAdminPage } from './pages/news-admin/news-admin-page';
import { PlayersPage } from './pages/players/players-page';
import { canManageNews } from '../../core/auth/news-permissions';
import { StaffPlayersService } from '../../core/admin/staff-players.service';
import { RULES } from './content';

type PageKey =
  | 'concept' | 'rules' | 'activities' | 'news' | 'news-detail' | 'login'
  | 'whitelist' | 'shop' | 'product' | 'cart' | 'checkout' | 'settings' | 'notifications' | 'hub'
  | 'admin' | 'players' | 'applications' | 'bans' | 'roles' | 'shop-admin'
  | 'vehicles' | 'businesses' | 'houses' | 'announcements'
  | 'audit' | 'tickets' | 'integrations' | 'fivem' | 'analytics';

interface DemoRow { id: string; cells: string[]; status: string; }

type TicketSortKey = 'createdAt' | 'updatedAt';

export function filterDemoFiveMPlayers(players: DemoFiveMOnlinePlayer[], query: string, status: 'all' | DemoFiveMOnlinePlayer['status']): DemoFiveMOnlinePlayer[] {
  const normalized = query.trim().toLowerCase();
  return players.filter(player => (!normalized || `${player.id} ${player.name} ${player.characterName ?? ''} ${player.discord ?? ''}`.toLowerCase().includes(normalized)) && (status === 'all' || player.status === status));
}

export function filterDemoFiveMResources(resources: DemoFiveMResource[], query: string, state: 'all' | DemoFiveMResourceState): DemoFiveMResource[] {
  const normalized = query.trim().toLowerCase();
  return resources.filter(resource => (!normalized || `${resource.name} ${resource.category}`.toLowerCase().includes(normalized)) && (state === 'all' || resource.state === state));
}

export function filterDemoTickets(tickets: DemoTicket[], query: string, status: 'all' | DemoTicketStatus, category: 'all' | DemoTicketCategory, priority: 'all' | DemoTicketPriority, assigned: string, sort: { key: TicketSortKey; direction: 'asc' | 'desc' }): DemoTicket[] {
  const normalized = query.trim().toLowerCase();
  return tickets.filter(ticket => (!normalized || `${ticket.id} ${ticket.reference} ${ticket.subject} ${ticket.description} ${ticket.creatorDisplayName}`.toLowerCase().includes(normalized)) && (status === 'all' || ticket.status === status) && (category === 'all' || ticket.category === category) && (priority === 'all' || ticket.priority === priority) && (assigned === 'all' || (ticket.assignedStaffId ?? '') === assigned)).sort((left, right) => {
    const result = left[sort.key].localeCompare(right[sort.key]);
    return sort.direction === 'asc' ? result : -result;
  });
}

@Component({
  selector: 'nr-portal-page',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule, NewsPage, NewsDetailPage, AuditPage, LoginPage, WhitelistPage, AdminPage, ApplicationsPage, ShopAdminPage, NewsAdminPage, PlayersPage],
  // One StaffPlayersService per page, so each visit starts with an empty list (as before).
  providers: [StaffPlayersService],
  templateUrl: './portal-page.html',
  styleUrl: './portal-page.scss'
})
export class PortalPage {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  readonly store = inject(DemoStore);
  readonly language = inject(LanguageService);
  readonly auth = inject(DemoAuthService);
  readonly discord = inject(DemoDiscordService);
  readonly fivem = inject(DemoFiveMService);
  readonly analytics = inject(DemoAnalyticsService);
  private readonly modal = inject(DemoModalService);
  private readonly http = inject(HttpClient);
  readonly session = inject(SessionService);

  readonly page = signal<PageKey>((this.route.snapshot.data['page'] as PageKey) || 'concept');
  // The URL path of this page, for example '/admin/audit' (two routes can share one page key).
  readonly currentPath = signal(this.routePath());
  readonly isRealAdminPage = computed(() => isRealAdminPath(this.currentPath()));
  readonly slug = signal(this.route.snapshot.paramMap.get('slug') || '');
  readonly activeRule = signal(0);
  readonly searchTerm = signal('');
  private readonly staffPlayers = inject(StaffPlayersService);
  readonly realPlayers = this.staffPlayers.players;
  readonly realBans = signal<DemoBan[]>([]);
  readonly banPlayerId = signal('');
  readonly banReasonText = signal('');
  readonly banTypeChoice = signal<'temporary' | 'permanent'>('temporary');
  readonly banDays = signal(7);
  readonly banSearch = signal('');
  readonly banTypeFilter = signal<'all' | DemoBan['type']>('all');
  readonly banStatusFilter = signal<'all' | DemoBan['status']>('all');
  readonly banSort = signal<{ key: 'playerName' | 'startDate' | 'expiryDate'; direction: 'asc' | 'desc' }>({ key: 'startDate', direction: 'desc' });
  readonly unbanSearch = signal('');
  readonly unbanStatusFilter = signal<'all' | 'Pending' | 'Approved' | 'Rejected'>('all');
  readonly selectedUnbanRequest = signal<DemoUnbanRequest | null>(null);
  readonly banReviewReason = signal('');
  readonly submitting = signal(false);
  readonly ticketMode = signal<'player' | 'staff'>('player');
  readonly ticketSearch = signal('');
  readonly ticketStatusFilter = signal<'all' | DemoTicketStatus>('all');
  readonly ticketCategoryFilter = signal<'all' | DemoTicketCategory>('all');
  readonly ticketPriorityFilter = signal<'all' | DemoTicketPriority>('all');
  readonly ticketAssignedFilter = signal('all');
  readonly ticketSort = signal<{ key: TicketSortKey; direction: 'asc' | 'desc' }>({ key: 'updatedAt', direction: 'desc' });
  readonly ticketPage = signal(1);
  readonly ticketPageSize = 8;
  readonly selectedTicket = signal<DemoTicket | null>(null);
  readonly ticketComposerOpen = signal(false);
  readonly ticketReply = signal('');
  readonly ticketAssignee = signal('');
  readonly ticketForm = this.fb.group({ subject: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]], category: ['General Support' as DemoTicketCategory, Validators.required], priority: ['Normal' as DemoTicketPriority, Validators.required], description: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(4000)]] });
  readonly discordAccountStatus = computed(() => this.discord.accountStatus(this.auth.currentAccount()));
  readonly fivemPlayerSearch = signal('');
  readonly fivemPlayerStatus = signal<'all' | DemoFiveMOnlinePlayer['status']>('all');
  readonly fivemResourceSearch = signal('');
  readonly fivemResourceState = signal<'all' | DemoFiveMResourceState>('all');
  readonly fivemEventSearch = signal('');
  readonly fivemPlayerPage = signal(1);
  readonly fivemPlayerPageSize = 5;
  readonly analyticsRange = signal<AnalyticsRangeKey>('all');
  readonly permissionModules = PERMISSION_MODULES;
  readonly permissionActions = PERMISSION_ACTIONS;
  readonly selectedRole = signal<DemoRole | null>(null);
  readonly roleDraft = signal<Partial<Record<PermissionModule, PermissionAction[]>> | null>(null);
  readonly roleOrder: DemoRole[] = ['Owner', 'Admin', 'Supervisor', 'Moderator', 'Whitelisted Citizen', 'Citizen'];

  readonly settingsForm = this.fb.group({
    displayName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40)]],
    language: ['en' as 'en' | 'ar', Validators.required],
    density: ['comfortable' as 'comfortable' | 'compact', Validators.required],
    ticketUpdates: [true], ticketReplies: [true], accountNotifications: [true], discordDemoNotifications: [true]
  });
  readonly settingsSaved = signal(false);

  // Public shop pages read the real API (see core/shop/public-shop.service.ts).
  readonly publicShop = inject(PublicShopService);
  readonly formatPrice = formatPrice;
  readonly safeHttps = safeHttpsUrl;
  readonly isPurchasable = isPurchasable;
  // Real cart: only { slug, quantity } in the browser; prices always come from the API.
  readonly cart = inject(CartService);
  readonly pricedCart = computed(() => priceCart(this.cart.lines(), this.publicShop.products()));
  // How many lines the last successful load removed (deleted or hidden products).
  readonly cartRemovedCount = signal(0);

  readonly canManageBans = computed(() => ['Owner', 'Supervisor'].includes(this.session.user()?.role ?? ''));
  readonly canViewStaffTickets = computed(() => this.ticketMode() === 'staff' && this.auth.canViewStaffTickets());

  readonly filteredBans = computed(() => {
    const query = this.banSearch().trim().toLowerCase();
    const type = this.banTypeFilter();
    const status = this.banStatusFilter();
    const sort = this.banSort();
    return this.realBans().filter(ban => (!query || `${ban.playerName} ${ban.discord} ${ban.reason} ${ban.id}`.toLowerCase().includes(query)) && (type === 'all' || ban.type === type) && (status === 'all' || ban.status === status)).sort((left, right) => {
      const result = left[sort.key].localeCompare(right[sort.key]);
      return sort.direction === 'asc' ? result : -result;
    });
  });
  readonly filteredUnbanRequests = computed(() => {
    const query = this.unbanSearch().trim().toLowerCase();
    const status = this.unbanStatusFilter();
    return this.store.unbanRequests().filter(request => (!query || `${request.applicant} ${request.reason} ${request.id}`.toLowerCase().includes(query)) && (status === 'all' || request.status === status));
  });
  readonly publishedNews = computed(() => this.store.getPublishedNews());
  readonly filteredTickets = computed(() => filterDemoTickets(this.store.getVisibleTickets(), this.ticketSearch(), this.ticketStatusFilter(), this.ticketCategoryFilter(), this.ticketPriorityFilter(), this.ticketAssignedFilter(), this.ticketSort()));
  readonly canViewFiveM = computed(() => this.fivem.canView());
  readonly filteredFiveMPlayers = computed(() => filterDemoFiveMPlayers(this.canViewFiveM() ? this.fivem.onlinePlayers : [], this.fivemPlayerSearch(), this.fivemPlayerStatus()));
  readonly pagedFiveMPlayers = computed(() => this.filteredFiveMPlayers().slice((this.fivemPlayerPage() - 1) * this.fivemPlayerPageSize, this.fivemPlayerPage() * this.fivemPlayerPageSize));
  readonly fivemPlayerPageCount = computed(() => Math.max(1, Math.ceil(this.filteredFiveMPlayers().length / this.fivemPlayerPageSize)));
  readonly filteredFiveMResources = computed(() => filterDemoFiveMResources(this.canViewFiveM() ? this.fivem.resources : [], this.fivemResourceSearch(), this.fivemResourceState()));
  readonly filteredFiveMEvents = computed(() => { const query = this.fivemEventSearch().trim().toLowerCase(); return (this.canViewFiveM() ? this.fivem.events : []).filter(event => !query || `${event.type} ${event.description} ${event.id}`.toLowerCase().includes(query)); });
  readonly analyticsReport = computed(() => this.analytics.buildReport(this.analytics.getRange(this.analyticsRange())));
  readonly canViewAnalytics = computed(() => this.analytics.canView());
  readonly pagedTickets = computed(() => { const start = (this.ticketPage() - 1) * this.ticketPageSize; return this.filteredTickets().slice(start, start + this.ticketPageSize); });
  readonly ticketPageCount = computed(() => Math.max(1, Math.ceil(this.filteredTickets().length / this.ticketPageSize)));
  readonly ticketStaffAccounts = computed(() => this.auth.accounts.filter(account => ['Owner', 'Admin', 'Supervisor', 'Moderator'].includes(account.role)));
  readonly unreadNotificationCount = computed(() => this.store.getVisibleNotifications().filter(notification => !notification.read).length);
  readonly notificationSearch = signal('');
  readonly notificationReadFilter = signal<'all' | 'unread' | 'read'>('all');
  readonly notificationCategoryFilter = signal<'all' | import('../../core/data/demo-store').DemoNotificationCategory>('all');
  readonly notificationCategories = ['Account', 'Security', 'Whitelist', 'Applications', 'Bans', 'Support Tickets', 'Announcements', 'Server Status', 'System'] as const;
  readonly filteredNotifications = computed(() => {
    const query = this.notificationSearch().trim().toLowerCase();
    const read = this.notificationReadFilter();
    const category = this.notificationCategoryFilter();
    return this.store.getVisibleNotifications().filter(notification => (!query || `${notification.title} ${notification.message}`.toLowerCase().includes(query)) && (read === 'all' || (read === 'unread' ? !notification.read : notification.read)) && (category === 'all' || (notification.category ?? 'System') === category));
  });
  ticketCount(status: DemoTicketStatus | 'all'): number { return status === 'all' ? this.store.getVisibleTickets().length : this.store.getVisibleTickets().filter(ticket => ticket.status === status).length; }

  setNotificationSearch(value: string): void { this.notificationSearch.set(value); }
  setNotificationReadFilter(value: 'all' | 'unread' | 'read'): void { this.notificationReadFilter.set(value); }
  setNotificationCategoryFilter(value: 'all' | import('../../core/data/demo-store').DemoNotificationCategory): void { this.notificationCategoryFilter.set(value); }
  markNotificationRead(id: string): void { this.store.markNotificationRead(id); }
  markAllNotificationsRead(): void { this.store.markAllNotificationsRead(); }
  deleteNotification(id: string): void { this.store.deleteNotification(id); }
  confirmClearNotifications(): void { this.modal.open({ title: this.tr('Clear notifications', 'مسح الإشعارات'), message: this.tr('Remove all notifications for this demo account?', 'هل تريد حذف جميع إشعارات هذا الحساب التجريبي؟'), tone: 'warning', confirmLabel: this.tr('Clear all', 'مسح الكل'), onConfirm: () => this.store.clearNotifications() }); }

  get isReadOnlyAdmin(): boolean {
    return this.isAdmin && this.page() === 'announcements' && !canManageNews(this.session.user()?.role);
  }

  readonly pageInfo = computed(() => {
    const key = this.page();
    const map: Record<PageKey, [string, string, string]> = {
      concept: ['Server concept', 'Discover the city', 'A serious roleplay environment built around player-driven stories, meaningful choices and a living community.'],
      rules: ['City rules', 'Respect the roleplay', 'A clear set of standards helps every citizen enjoy a fair and immersive experience.'],
      activities: ['Activities', 'Find your place in the city', 'Explore opportunities, meet people and create stories worth remembering.'],
      news: ['News & announcements', 'What is happening in NIGHTMARE', 'The latest community updates and server announcements.'],
      'news-detail': ['Community update', 'Latest announcement', 'A preview article using sample content.'],
      login: ['Welcome back', 'Connect your Discord account', 'Authentication is a frontend preview. Discord OAuth2 is not connected yet.'],
      whitelist: ['Whitelist application', 'Become a citizen', 'Complete the application form. Your submission will be reviewed by our staff team.'],
      shop: ['City store', 'Support the community', 'Browse our products. Purchases happen on an external store.'],
      product: ['Product details', 'A closer look', 'Purchases happen on an external store.'],
      cart: ['Shopping cart', 'Review your selection', 'Your cart is saved in this browser.'],
      checkout: ['Checkout', 'Review your items', 'Payment is handled by the external store.'],
      settings: ['Account settings', 'Control your local preferences', 'Manage supported profile, appearance, language and notification preferences.'],
      notifications: ['Notifications', 'Stay up to date', 'Review local account, support, order and payment notifications.'],
      hub: ['Player hub', 'Your citizen dashboard', 'Sample account information shown for frontend evaluation only.'],
      admin: ['Administration', 'Control center', 'Demo dashboard data. Administrative actions are not connected to a server.'],
      players: ['Player management', 'Citizens directory', 'Review sample player records and their current statuses.'],
      applications: ['Whitelist management', 'Review applications', 'Sample applications for demonstrating administrative workflows.'],
      bans: ['Ban management', 'Moderation records', 'Real bans. A banned account cannot log in. In-game (FiveM) enforcement is not connected yet.'],
      roles: ['Discord roles', 'Role configuration', 'Preview role mappings. Discord changes are not executed.'],
      'shop-admin': ['Shop management', 'Manage the catalogue', 'Products, prices and external purchase links. This site takes no payment.'],
      vehicles: ['Vehicle management', 'City vehicle catalogue', 'Sample vehicle records for the administration interface.'],
      businesses: ['Business management', 'Registered businesses', 'Sample businesses and ownership information.'],
      houses: ['House management', 'Property directory', 'Sample property records for administration.'],
      announcements: ['News', 'Community communication', 'Create, edit, publish and delete news articles. Homepage notices are managed below.'],
      audit: ['Audit logs', 'Administrative activity', 'Read-only journal of administrative actions recorded by the server.'],
      tickets: ['Support tickets', 'Help desk', 'Local player and staff support conversations.'],
      fivem: ['FiveM server', 'Server management', 'Read-only demo telemetry for the NIGHTMARE RP FiveM server.'],
      analytics: ['Admin analytics', 'Reports and insights', 'Aggregated insights calculated from available local demo records.'],
      integrations: ['Integration status', 'Connected services', 'All integrations are currently in preview mode and are not connected.']
    };
    return map[key];
  });

  readonly rows = computed<DemoRow[]>(() => {
    const key = this.page();
    const datasets: Partial<Record<PageKey, DemoRow[]>> = {
      players: [
        { id: 'NR-1042', cells: ['Alex Morgan', 'alexm#2041', 'Citizen', '24 Nov 2026'], status: 'Active' },
        { id: 'NR-1043', cells: ['Sam Carter', 'samc#8812', 'New citizen', '23 Nov 2026'], status: 'Pending' },
        { id: 'NR-1044', cells: ['Jordan Blake', 'jblake#1180', 'Citizen', '21 Nov 2026'], status: 'Active' }
      ],
      applications: [
        { id: 'APP-2031', cells: ['Alex Morgan', 'alexm#2041', '24 Nov 2026'], status: 'Pending' },
        { id: 'APP-2030', cells: ['Sam Carter', 'samc#8812', '23 Nov 2026'], status: 'Modification requested' },
        { id: 'APP-2029', cells: ['Jordan Blake', 'jblake#1180', '22 Nov 2026'], status: 'Accepted' },
        { id: 'APP-2028', cells: ['Taylor Reed', 'treed#5301', '21 Nov 2026'], status: 'Rejected' }
      ],
      bans: [
        { id: 'BAN-0081', cells: ['DemoCitizen01', 'Fail RP', 'Staff review', '22 Nov 2026'], status: 'Active' },
        { id: 'BAN-0080', cells: ['DemoCitizen02', 'Expired', 'Automatic', '18 Nov 2026'], status: 'Expired' }
      ],
      roles: [
        { id: 'ROLE-01', cells: ['Verified', 'Member verification', 'Automatic'], status: 'Enabled' },
        { id: 'ROLE-02', cells: ['Whitelist', 'Approved applicants', 'On approval'], status: 'Enabled' },
        { id: 'ROLE-03', cells: ['Supporter', 'Store entitlement', 'Manual preview'], status: 'Disabled' }
      ],
      vehicles: [
        { id: 'VEH-001', cells: ['Sultan RS', 'Sports', 'Premium showroom'], status: 'Available' },
        { id: 'VEH-002', cells: ['Buffalo STX', 'Muscle', 'City dealership'], status: 'Available' },
        { id: 'VEH-003', cells: ['Blista', 'Compact', 'Starter fleet'], status: 'Unavailable' }
      ],
      businesses: [
        { id: 'BIZ-001', cells: ['Benny’s Workshop', 'Automotive', 'Alex Morgan'], status: 'Active' },
        { id: 'BIZ-002', cells: ['Night Owl Café', 'Hospitality', 'Sam Carter'], status: 'Pending' }
      ],
      houses: [
        { id: 'PROP-101', cells: ['Mirror Park 14', 'Apartment', 'NR-1042'], status: 'Owned' },
        { id: 'PROP-102', cells: ['Vinewood Hills 02', 'Villa', 'Unassigned'], status: 'Available' }
      ],
      announcements: this.store.newsArticles().map(article => ({ id: article.id, cells: [article.title, 'All citizens', article.date], status: 'Published' })),
      audit: [
        { id: 'LOG-801', cells: ['AdminDemo', 'Updated demo announcement', '24 Nov 2026 18:42'], status: 'Recorded' },
        { id: 'LOG-800', cells: ['SupervisorDemo', 'Reviewed sample application', '24 Nov 2026 17:10'], status: 'Recorded' }
      ]
    };
    const query = this.searchTerm().trim().toLowerCase();
    return (datasets[key] ?? []).filter(row =>
      !query || [row.id, ...row.cells, row.status].join(' ').toLowerCase().includes(query)
    );
  });

  constructor() {
    this.route.data.subscribe(data => { this.page.set((data['page'] as PageKey) || 'concept'); this.currentPath.set(this.routePath()); this.ticketMode.set((data['ticketMode'] as 'player' | 'staff') || 'player'); if (data['page'] === 'settings') this.loadSettings();  if (data['page'] === 'shop') this.publicShop.loadProducts(products => this.cart.keepOnly(products.map(item => item.slug))); if (data['page'] === 'cart' || data['page'] === 'checkout') this.loadCartProducts(); if (data['page'] === 'bans') { this.loadBans(); this.staffPlayers.load(); }});
    // Runs on the first visit and every time only the slug changes (product to product).
    this.route.paramMap.subscribe(params => { this.slug.set(params.get('slug') || ''); if (this.page() === 'product') this.publicShop.loadProduct(this.slug()); });
  }

  loadSettings(): void {
    const account = this.auth.currentAccount();
    const preferences = account ? this.store.getUserPreferences(account.id) : null;
    if (!account || !preferences) return;
    this.settingsForm.reset({ displayName: account.name, language: preferences.language, density: preferences.density, ...preferences.notifications });
    this.applyDensity(preferences.density);
    this.settingsSaved.set(false);
  }

  applyDensity(density: 'comfortable' | 'compact'): void { document.documentElement.dataset['density'] = density; }

  saveSettings(): void {
    const account = this.auth.currentAccount();
    this.settingsForm.markAllAsTouched();
    if (!account || this.settingsForm.invalid) return;
    const values = this.settingsForm.getRawValue();
    this.modal.open({ title: this.tr('Save account settings', 'حفظ إعدادات الحساب'), message: this.tr('Apply these supported local preferences to your demo account?', 'هل تريد تطبيق هذه الإعدادات المحلية المدعومة على حسابك التجريبي؟'), tone: 'warning', confirmLabel: this.tr('Save settings', 'حفظ الإعدادات'), onConfirm: () => {
      const previousName = account.name;
      if (!this.store.updateUserPreferences({ language: values.language as 'en' | 'ar', density: values.density as 'comfortable' | 'compact', notifications: { ticketUpdates: !!values.ticketUpdates, ticketReplies: !!values.ticketReplies, accountNotifications: !!values.accountNotifications, discordDemoNotifications: !!values.discordDemoNotifications } }) || !this.auth.updateCurrentDisplayName(values.displayName ?? '')) return;
      if (previousName !== this.auth.currentAccount()?.name) this.store.recordAudit({ actorName: this.auth.currentAccount()?.name ?? previousName, actorRole: account.role, actionType: 'Display name changed', targetType: 'Account', targetId: account.id, description: 'Updated the local display name', previousValues: { displayName: previousName }, newValues: { displayName: this.auth.currentAccount()?.name }, status: 'Success' });
      this.language.setLanguage(values.language as 'en' | 'ar');
      this.applyDensity(values.density as 'comfortable' | 'compact');
      this.settingsSaved.set(true);
      this.modal.open({ title: this.tr('Settings saved', 'تم حفظ الإعدادات'), message: this.tr('Your supported local settings were saved for this demo account.', 'تم حفظ إعداداتك المحلية المدعومة لهذا الحساب التجريبي.'), tone: 'success' });
    } });
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  setFiveMPlayerSearch(value: string): void { this.fivemPlayerSearch.set(value); this.fivemPlayerPage.set(1); }
  setFiveMPlayerStatus(value: 'all' | DemoFiveMOnlinePlayer['status']): void { this.fivemPlayerStatus.set(value); this.fivemPlayerPage.set(1); }
  setFiveMPlayerPage(value: number): void { this.fivemPlayerPage.set(Math.min(Math.max(1, value), this.fivemPlayerPageCount())); }
  setFiveMResourceSearch(value: string): void { this.fivemResourceSearch.set(value); }
  setFiveMResourceState(value: 'all' | DemoFiveMResourceState): void { this.fivemResourceState.set(value); }
  setFiveMEventSearch(value: string): void { this.fivemEventSearch.set(value); }
  fiveMControl(control: 'Start Server' | 'Stop Server' | 'Restart Server' | 'Enable Maintenance' | 'Disable Maintenance'): void {
    this.modal.open({ title: this.tr('Demo control disabled', 'التحكم التجريبي معطل'), message: this.tr(`${control} requires a future secure backend integration. No server command was sent and no state changed.`, `يتطلب ${control} تكاملاً آمناً مع الخادم مستقبلاً. لم يتم إرسال أي أمر ولم تتغير الحالة.`), tone: 'info' });
  }
  setAnalyticsRange(value: AnalyticsRangeKey): void { this.analyticsRange.set(value); }
  analyticsMax(items: Array<{ value: number }>): number { return Math.max(1, ...items.map(item => item.value)); }
  exportAnalytics(): void {
    if (!this.canViewAnalytics()) return;
    const blob = new Blob([this.analytics.toCsv(this.analyticsReport())], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `nightmare-rp-analytics-${this.analyticsRange()}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  setSearch(value: string): void { this.searchTerm.set(value); }
  setBanSearch(value: string): void { this.banSearch.set(value); }
  setBanTypeFilter(value: string): void { this.banTypeFilter.set(value as 'all' | DemoBan['type']); }
  setBanStatusFilter(value: string): void { this.banStatusFilter.set(value as 'all' | DemoBan['status']); }
  setBanSort(key: 'playerName' | 'startDate' | 'expiryDate'): void { const current = this.banSort(); this.banSort.set({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }); }
  setUnbanSearch(value: string): void { this.unbanSearch.set(value); }
  setUnbanStatusFilter(value: string): void { this.unbanStatusFilter.set(value as 'all' | 'Pending' | 'Approved' | 'Rejected'); }
  setTicketSearch(value: string): void { this.ticketSearch.set(value); this.ticketPage.set(1); }
  setTicketStatusFilter(value: string): void { this.ticketStatusFilter.set(value as 'all' | DemoTicketStatus); this.ticketPage.set(1); }
  setTicketCategoryFilter(value: string): void { this.ticketCategoryFilter.set(value as 'all' | DemoTicketCategory); this.ticketPage.set(1); }
  setTicketPriorityFilter(value: string): void { this.ticketPriorityFilter.set(value as 'all' | DemoTicketPriority); this.ticketPage.set(1); }
  setTicketAssignedFilter(value: string): void { this.ticketAssignedFilter.set(value); this.ticketPage.set(1); }
  setTicketSort(key: TicketSortKey): void { const current = this.ticketSort(); this.ticketSort.set({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }); }
  setTicketPage(page: number): void { this.ticketPage.set(Math.min(Math.max(page, 1), this.ticketPageCount())); }
  openNewTicket(): void { if (!this.auth.canCreateOwnTickets()) return; this.ticketForm.reset({ subject: '', category: 'General Support', priority: 'Normal', description: '' }); this.ticketComposerOpen.set(true); }
  closeNewTicket(): void { this.ticketComposerOpen.set(false); }
  openTicketDetails(ticket: DemoTicket): void { this.selectedTicket.set(this.store.getTicket(ticket.id)); this.ticketReply.set(''); this.ticketAssignee.set(ticket.assignedStaffId ?? ''); }
  closeTicketDetails(): void { this.selectedTicket.set(null); this.ticketReply.set(''); }
  saveTicket(): void {
    this.ticketForm.markAllAsTouched();
    if (this.ticketForm.invalid || !this.auth.canCreateOwnTickets()) return;
    const value = this.ticketForm.getRawValue();
    const ticket = this.store.createTicket({ subject: value.subject ?? '', category: value.category as DemoTicketCategory, priority: value.priority as DemoTicketPriority, description: value.description ?? '' });
    if (ticket) { this.ticketForm.reset({ subject: '', category: 'General Support', priority: 'Normal', description: '' }); this.ticketComposerOpen.set(false); this.openTicketDetails(ticket); this.modal.open({ title: 'Ticket created', message: `Your support ticket ${ticket.reference} was saved locally.`, tone: 'success' }); }
  }
  setTicketReply(value: string): void { this.ticketReply.set(value); }
  replyToTicket(ticket: DemoTicket): void {
    if (!this.store.addTicketMessage(ticket.id, this.ticketReply())) return;
    this.selectedTicket.set(this.store.getTicket(ticket.id));
    this.ticketReply.set('');
  }
  requestCloseTicket(ticket: DemoTicket): void {
    if (!this.auth.canCloseTickets()) return;
    this.modal.open({ title: 'Close ticket', message: `Close ${ticket.reference}? The conversation history will be preserved.`, tone: 'warning', confirmLabel: 'Close ticket', onConfirm: () => { if (this.store.closeTicket(ticket.id)) this.selectedTicket.set(this.store.getTicket(ticket.id)); } });
  }
  requestTicketStatus(ticket: DemoTicket, status: DemoTicketStatus): void {
    if (!this.auth.canChangeTicketStatus()) return;
    this.modal.open({ title: 'Change ticket status', message: `Change ${ticket.reference} to ${status}?`, tone: 'warning', confirmLabel: 'Change status', onConfirm: () => { if (this.store.updateTicketStatus(ticket.id, status)) this.selectedTicket.set(this.store.getTicket(ticket.id)); } });
  }
  requestTicketAssignment(ticket: DemoTicket): void {
    if (!this.auth.canAssignTickets() || !this.ticketAssignee()) return;
    const staff = this.ticketStaffAccounts().find(account => account.id === this.ticketAssignee());
    if (!staff) return;
    this.modal.open({ title: 'Assign ticket', message: `Assign ${ticket.reference} to ${staff.name}?`, tone: 'warning', confirmLabel: 'Assign ticket', onConfirm: () => { if (this.store.assignTicket(ticket.id, staff.id)) this.selectedTicket.set(this.store.getTicket(ticket.id)); } });
  }
  setTicketAssignee(value: string): void { this.ticketAssignee.set(value); }
  openTicketNotification(notification: { id: string; ticketId?: string }): void { this.store.markNotificationRead(notification.id); if (!notification.ticketId) return; const ticket = this.store.getTicket(notification.ticketId); if (ticket) this.openTicketDetails(ticket); }
  roleDescription(role: DemoRole): string {
    return ({ Owner: 'Full control of the local administration preview.', Admin: 'Administrative access without permission-management changes.', Supervisor: 'Operational moderation and community communication access.', Moderator: 'Player and moderation review access.', 'Whitelisted Citizen': 'A whitelisted citizen account without administration access.', Citizen: 'A standard citizen account without administration access.' } satisfies Record<DemoRole, string>)[role];
  }
  roleUserCount(role: DemoRole): number { return this.auth.accounts.filter(account => account.role === role).length; }
  rolePermissionSummary(role: DemoRole): string[] { return Object.entries(this.auth.getRolePermissions(role)).flatMap(([module, actions]) => (actions ?? []).map(action => `${module}: ${action}`)); }
  openRoleDetails(role: DemoRole): void {
    this.selectedRole.set(role);
    this.roleDraft.set(Object.fromEntries(Object.entries(this.auth.getRolePermissions(role)).map(([module, actions]) => [module, [...(actions ?? [])]])) as Partial<Record<PermissionModule, PermissionAction[]>>);
  }
  closeRoleDetails(): void { this.selectedRole.set(null); this.roleDraft.set(null); }
  hasDraftPermission(module: PermissionModule, action: PermissionAction): boolean { return (this.roleDraft()?.[module] ?? []).includes(action); }
  toggleRolePermission(module: PermissionModule, action: PermissionAction): void {
    const role = this.selectedRole();
    if (!role || role === 'Owner' || !this.auth.canManageRolePermissions()) return;
    this.roleDraft.update(draft => {
      const next = { ...(draft ?? {}) };
      const actions = new Set(next[module] ?? []);
      actions.has(action) ? actions.delete(action) : actions.add(action);
      next[module] = [...actions];
      return next;
    });
  }
  saveRolePermissions(): void {
    const role = this.selectedRole();
    const permissions = this.roleDraft();
    if (!role || !permissions || role === 'Owner' || !this.auth.canManageRolePermissions()) return;
    this.modal.open({ title: 'Save role permissions', message: `Apply the edited permissions to the ${role} role?`, tone: 'warning', confirmLabel: 'Save changes', onConfirm: () => {
      if (this.store.updateRolePermissions(role, permissions)) {
        this.openRoleDetails(role);
        this.modal.open({ title: 'Permissions saved', message: 'The role permissions and audit event were saved locally.', tone: 'success' });
      }
    } });
  }
  openUnbanRequest(request: DemoUnbanRequest): void { this.selectedUnbanRequest.set(request); this.banReviewReason.set(request.decisionNotes); }
  closeUnbanRequest(): void { this.selectedUnbanRequest.set(null); this.banReviewReason.set(''); }
  setBanReviewReason(value: string): void { this.banReviewReason.set(value); }

  requestUnbanDecision(request: DemoUnbanRequest, decision: 'Approved' | 'Rejected'): void {
    if (!this.auth.canManageBans()) return;
    const notes = this.banReviewReason().trim();
    if (decision === 'Rejected' && !notes) {
      this.modal.open({ title: 'Rejection reason required', message: 'Enter a reason in the review notes field before rejecting this unban request.', tone: 'warning' });
      return;
    }
    this.modal.open({ title: `${decision} unban request`, message: `Confirm ${decision.toLowerCase()}ing ${request.applicant}'s unban request?`, tone: decision === 'Approved' ? 'success' : 'warning', confirmLabel: decision, onConfirm: () => this.commitUnbanDecision(request.id, decision, notes) });
  }

  private commitUnbanDecision(id: string, decision: 'Approved' | 'Rejected', notes: string): void {
    if (!this.store.reviewUnbanRequest(id, decision, notes)) return;
    this.selectedUnbanRequest.set(this.store.unbanRequests().find(request => request.id === id) ?? null);
    this.modal.open({ title: `Unban request ${decision.toLowerCase()}`, message: 'The unban decision and ban history were saved locally.', tone: 'success' });
  }

    private loadBans(): void {
    this.http
      .get<{ bans: { id: string; playerId: string | null; username: string | null; displayName: string | null; reason: string; type: 'temporary' | 'permanent'; status: 'active' | 'lifted' | 'expired'; startsAt: string; expiresAt: string | null; staffMember: string | null }[] }>(`${API_URL}/bans`, { withCredentials: true })
      .subscribe({
        next: response => this.realBans.set(response.bans.map(item => ({
          id: item.id,
          playerId: item.playerId ?? '',
          playerName: item.displayName ?? 'Deleted account',
          discord: item.username ?? '—',
          reason: item.reason,
          type: item.type === 'temporary' ? 'Temporary' : 'Permanent',
          startDate: item.startsAt,
          expiryDate: item.expiresAt ?? 'Never',
          staffMember: item.staffMember ?? '—',
          status: item.status === 'active' ? 'Active' : item.status === 'lifted' ? 'Lifted' : 'Expired'
        }))),
        error: () => this.modal.open({ title: 'Could not load bans', message: 'Log in with Discord again and refresh the page.', tone: 'warning' })
      });
  }

  setBanPlayerId(value: string): void { this.banPlayerId.set(value); }
  setBanReasonText(value: string): void { this.banReasonText.set(value); }
  setBanTypeChoice(value: string): void { this.banTypeChoice.set(value === 'permanent' ? 'permanent' : 'temporary'); }
  setBanDays(value: string): void { this.banDays.set(Math.max(1, Math.min(365, Math.floor(Number(value)) || 1))); }

  submitBan(): void {
    const playerId = this.banPlayerId();
    const reason = this.banReasonText().trim();
    if (!this.canManageBans() || !playerId || reason.length < 5) {
      this.modal.open({ title: 'Ban not created', message: 'Choose a player and write a reason of at least 5 characters.', tone: 'warning' });
      return;
    }
    const type = this.banTypeChoice();
    const player = this.realPlayers().find(item => item.id === playerId);
    const body = type === 'temporary' ? { playerId, reason, type, days: this.banDays() } : { playerId, reason, type };
    this.modal.open({
      title: 'Ban player',
      message: `Ban ${player?.name ?? 'this player'} (${type === 'temporary' ? this.banDays() + ' days' : 'permanent'})? They will be logged out and blocked from logging in.`,
      tone: 'warning',
      confirmLabel: 'Ban player',
      onConfirm: () => this.http
        .post(`${API_URL}/bans`, body, { withCredentials: true })
        .subscribe({
          next: () => {
            this.banPlayerId.set('');
            this.banReasonText.set('');
            this.loadBans();
            this.staffPlayers.load();
            this.modal.open({ title: 'Player banned', message: `${player?.name ?? 'The player'} is banned.`, tone: 'success' });
          },
          error: (error: HttpErrorResponse) => this.modal.open({ title: 'Ban not created', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
        })
    });
  }

  liftBan(ban: DemoBan): void {
    if (!this.canManageBans() || ban.status !== 'Active') return;
    this.modal.open({
      title: 'Lift ban',
      message: `Lift the ban on ${ban.playerName}? They will be able to log in again.`,
      tone: 'warning',
      confirmLabel: 'Lift ban',
      onConfirm: () => this.http
        .post(`${API_URL}/bans/${ban.id}/lift`, {}, { withCredentials: true })
        .subscribe({
          next: () => {
            this.loadBans();
            this.staffPlayers.load();
            this.modal.open({ title: 'Ban lifted', message: `${ban.playerName} can log in again.`, tone: 'success' });
          },
          error: (error: HttpErrorResponse) => this.modal.open({ title: 'Ban not lifted', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
        })
    });
  }

  toggleRule(index: number): void { this.activeRule.set(this.activeRule() === index ? -1 : index); }

  // The real cart arrives in step 4. Nothing is added anywhere for now.
  addToCart(slug: string): void {
    if (this.cart.add(slug)) {
      this.modal.open({ title: this.tr('Added to cart', 'تمت الإضافة إلى السلة'), message: this.tr('The item is in your cart.', 'المنتج في سلتك.'), tone: 'success' });
    } else {
      this.modal.open({ title: this.tr('Cart is full', 'السلة ممتلئة'), message: this.tr('Your cart can hold up to 50 different products. Remove one to add another.', 'يمكن أن تحتوي سلتك على 50 منتجًا مختلفًا كحد أقصى. احذف منتجًا لإضافة آخر.'), tone: 'warning' });
    }
  }

  // The cart is cleaned up ONLY after a successful product list; never while loading or on an error.
  loadCartProducts(): void {
    this.cartRemovedCount.set(0);
    this.publicShop.loadProducts(products => this.cartRemovedCount.set(this.cart.keepOnly(products.map(item => item.slug))));
  }

  productImageFailed(event: Event): void {
    const image = event.target as HTMLImageElement;
    image.hidden = true;
    image.parentElement?.classList.add('image-fallback-visible');
  }

  editNews(id: string): void {
    if (!this.store.updateNewsArticle(id, { description: 'Updated locally by an authorized staff member.' })) {
      return this.demoAction('You do not have permission to manage news');
    }
    this.demoAction('News article updated');
  }

  deleteNews(id: string): void {
    if (!this.store.deleteNewsArticle(id)) {
      return this.demoAction('You do not have permission to manage news');
    }
    this.demoAction('News article deleted');
  }

  demoAction(label: string): void {
    if (this.page() === 'announcements' && !this.auth.canManageNews() && ['Create new record', 'Edit record', 'Delete record'].includes(label)) return;
    this.modal.open({ title: this.tr(label, label), message: this.tr(label + ' is a preview action. No backend request was made and no data was changed on a server.', 'هذا إجراء تجريبي. لم يتم إرسال طلب إلى الخادم ولم يتم تغيير أي بيانات على خادم.'), tone: 'info' });
  }

  private routePath(): string {
    return '/' + this.route.snapshot.url.map(segment => segment.path).join('/');
  }

  get isAdmin(): boolean {
    return ['admin','players','applications','bans','roles','shop-admin','vehicles','businesses','houses','announcements','audit','tickets','fivem','analytics','integrations'].includes(this.page());
  }

  get tableHeaders(): string[] {
    const map: Partial<Record<PageKey, string[]>> = {
      players: ['Player', 'Discord', 'Account type', 'Last seen'],
      applications: ['Applicant', 'Discord', 'Submitted'],
      bans: ['Player', 'Reason', 'Issued by', 'Date'],
      roles: ['Role', 'Purpose', 'Assignment'],
      vehicles: ['Vehicle', 'Class', 'Location'],
      businesses: ['Business', 'Category', 'Owner'],
      houses: ['Property', 'Type', 'Owner'],
      announcements: ['Announcement', 'Audience', 'Date'],
      audit: ['Actor', 'Action', 'Timestamp']
      ,tickets: ['Reference', 'Subject', 'Creator', 'Updated']
    };
    return map[this.page()] ?? [];
  }

  readonly rules = RULES;

  readonly activities = [
    ['01', 'Emergency services', 'Work with other citizens in structured public-service roleplay.'],
    ['02', 'Businesses', 'Build a company, manage a team and create opportunities in the city.'],
    ['03', 'Street stories', 'Create character-driven stories and meaningful relationships.'],
    ['04', 'Community events', 'Take part in scheduled activities and server-wide experiences.']
  ];

  get newsItems(): string[][] {
    return this.publishedNews().map(article => [article.title, article.date, article.summary]);
  }
}
