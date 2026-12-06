import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { DemoAnnouncement, DemoApplication, DemoAuditEvent, DemoBan, DemoNewsArticle, DemoOrder, DemoOrderStatus, DemoPayment, DemoPaymentMethod, DemoPaymentOutcome, DemoPlayer, DemoStore, DemoTicket, DemoTicketCategory, DemoTicketPriority, DemoTicketStatus, DemoUnbanRequest, PlayerAccountStatus, PlayerWhitelistStatus } from '../../core/data/demo-store';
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

interface PublicArticle {
  slug: string;
  title: string;
  summary: string;
  content?: string;
  category: 'update' | 'event' | 'announcement';
  coverImage: string;
  publishedAt: string | null;
  author: string;
}

type PageKey =
  | 'concept' | 'rules' | 'activities' | 'news' | 'news-detail' | 'login'
  | 'whitelist' | 'shop' | 'product' | 'cart' | 'checkout' | 'payment' | 'settings' | 'notifications' | 'hub'
  | 'admin' | 'players' | 'applications' | 'bans' | 'roles' | 'shop-admin'
  | 'vehicles' | 'businesses' | 'houses' | 'orders' | 'announcements'
  | 'audit' | 'tickets' | 'integrations' | 'fivem' | 'analytics';

interface DemoRow { id: string; cells: string[]; status: string; }
type PlayerSortKey = 'name' | 'registeredAt' | 'lastActivity';
type AuditSortKey = 'timestamp' | 'actionType' | 'actorName';

// A product as GET /api/shop/manage returns it (price in cents).
interface ManagedProduct { id: string; slug: string; name: string; category: string; description: string; price: number; currency: string; badge: string; image: string; buyUrl: string; active: boolean; createdBy: string | null; }
interface ShopPermissions { create: boolean; edit: boolean; delete: boolean; }

// Empty, or https:// followed by a domain name (the server checks again).
const HTTPS_URL_PATTERN = /^(https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:[/?#]\S*)?)?$/;
const priceValidator: ValidatorFn = control => dollarsToCents(String(control.value ?? '')) === null ? { price: true } : null;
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

export interface PlayerHistoryEntry {
  id: string;
  eventType: string;
  description: string;
  timestamp: string;
  staffMember?: string;
  outcome?: string;
}

export function aggregatePlayerHistory(player: DemoPlayer, applications: DemoApplication[], bans: DemoBan[], unbanRequests: DemoUnbanRequest[], auditEvents: DemoAuditEvent[]): PlayerHistoryEntry[] {
  const entries: PlayerHistoryEntry[] = [];
  const playerApplications = applications.filter(application => application.playerId === player.id);
  const playerBans = bans.filter(ban => ban.playerId === player.id);
  const playerUnbanRequests = unbanRequests.filter(request => request.playerId === player.id);
  const relatedAuditEvents = auditEvents.filter(event => event.targetType === 'Player' && event.targetId === player.id
    || event.targetType === 'Application' && playerApplications.some(application => application.id === event.targetId)
    || event.targetType === 'Ban' && playerBans.some(ban => ban.id === event.targetId)
    || event.targetType === 'UnbanRequest' && playerUnbanRequests.some(request => request.id === event.targetId));

  for (const application of playerApplications) {
    entries.push({ id: `${application.id}-submitted`, eventType: 'Whitelist application', description: `Application submitted by ${application.applicantName}`, timestamp: application.applicationDate, outcome: application.status });
    if (application.status !== 'Pending') entries.push({ id: `${application.id}-reviewed`, eventType: 'Whitelist review', description: `${application.decision || application.status} whitelist application`, timestamp: application.reviewDate, staffMember: application.reviewer, outcome: application.status });
  }
  for (const ban of playerBans) entries.push({ id: ban.id, eventType: 'Ban', description: ban.reason, timestamp: ban.startDate, staffMember: ban.staffMember, outcome: `${ban.type} · ${ban.status}` });
  for (const request of playerUnbanRequests) {
    entries.push({ id: `${request.id}-submitted`, eventType: 'Unban request', description: request.reason, timestamp: request.submissionDate, outcome: request.status });
    if (request.status !== 'Pending') entries.push({ id: `${request.id}-reviewed`, eventType: 'Unban decision', description: request.decisionNotes || `${request.status} unban request`, timestamp: request.reviewDate, staffMember: request.reviewer, outcome: request.status });
  }
  for (const event of relatedAuditEvents) {
    const duplicateReview = (event.targetType === 'Application' && event.actionType.startsWith('Whitelist ')) || (event.targetType === 'UnbanRequest' && event.actionType.startsWith('Unban '));
    if (!duplicateReview) entries.push({ id: event.id, eventType: event.actionType, description: event.description, timestamp: event.timestamp, staffMember: `${event.actorName} · ${event.actorRole}`, outcome: event.status });
  }
  if (!playerApplications.length) player.whitelistHistory.forEach((entry, index) => entries.push({ id: `${player.id}-whitelist-${index}`, eventType: 'Whitelist history', description: entry, timestamp: 'Unavailable' }));
  if (!playerBans.length && !playerUnbanRequests.length) player.moderationHistory.filter(entry => entry !== 'No moderation records').forEach((entry, index) => entries.push({ id: `${player.id}-moderation-${index}`, eventType: 'Moderation history', description: entry, timestamp: 'Unavailable' }));
  return entries.sort((left, right) => (Date.parse(right.timestamp) || 0) - (Date.parse(left.timestamp) || 0));
}

export function filterAuditEvents(events: DemoAuditEvent[], query: string, action: string, role: string, date: string, sort: { key: AuditSortKey; direction: 'asc' | 'desc' }): DemoAuditEvent[] {
  const normalized = query.trim().toLowerCase();
  return events.filter(event => (!normalized || `${event.actorName} ${event.targetType} ${event.targetId} ${event.description} ${event.actionType}`.toLowerCase().includes(normalized)) && (action === 'all' || event.actionType === action) && (role === 'all' || event.actorRole === role) && (!date || event.timestamp.startsWith(date))).sort((left, right) => {
    const result = left[sort.key].localeCompare(right[sort.key]);
    return sort.direction === 'asc' ? result : -result;
  });
}

export function filterDemoPlayers(
  players: DemoPlayer[],
  query: string,
  whitelist: 'all' | PlayerWhitelistStatus,
  status: 'all' | PlayerAccountStatus,
  role: string,
  sort: { key: PlayerSortKey; direction: 'asc' | 'desc' }
): DemoPlayer[] {
  const normalizedQuery = query.trim().toLowerCase();
  return players
    .filter(player => (!normalizedQuery || `${player.name} ${player.discord}`.toLowerCase().includes(normalizedQuery))
      && (whitelist === 'all' || player.whitelistStatus === whitelist)
      && (status === 'all' || player.accountStatus === status)
      && (role === 'all' || player.role === role))
    .sort((left, right) => {
      const comparison = left[sort.key].localeCompare(right[sort.key]);
      return sort.direction === 'asc' ? comparison : -comparison;
    });
}

@Component({
  selector: 'nr-portal-page',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule],
  templateUrl: './portal-page.html',
  styleUrl: './portal-page.scss'
})
export class PortalPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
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
  readonly discordLoginUrl = `${API_URL}/auth/discord`;
  readonly sendingApplication = signal(false);

  readonly page = signal<PageKey>((this.route.snapshot.data['page'] as PageKey) || 'concept');
  // The URL path of this page, for example '/admin/audit' (two routes can share one page key).
  readonly currentPath = signal(this.routePath());
  readonly isRealAdminPage = computed(() => isRealAdminPath(this.currentPath()));
  readonly slug = signal(this.route.snapshot.paramMap.get('slug') || '');
  readonly activeRule = signal(0);
  readonly searchTerm = signal('');
  readonly playerSearch = signal('');
  readonly playerWhitelistFilter = signal<'all' | PlayerWhitelistStatus>('all');
  readonly playerStatusFilter = signal<'all' | PlayerAccountStatus>('all');
  readonly playerRoleFilter = signal('all');
  readonly playerSort = signal<{ key: PlayerSortKey; direction: 'asc' | 'desc' }>({ key: 'name', direction: 'asc' });
  readonly playerPage = signal(1);
  readonly playerPageSize = 5;
  readonly playerLoading = signal(false);
  readonly selectedPlayer = signal<DemoPlayer | null>(null);
  readonly playerEditMode = signal(false);
  readonly playerEditError = signal('');
  readonly applicationSearch = signal('');
  readonly applicationStatusFilter = signal<'all' | DemoApplication['status']>('all');
  readonly selectedApplication = signal<DemoApplication | null>(null);
  readonly realApplications = signal<DemoApplication[]>([]);
  readonly realPlayers = signal<DemoPlayer[]>([]);
  readonly realBans = signal<DemoBan[]>([]);
  readonly realNews = signal<DemoNewsArticle[]>([]);
  readonly realAnnouncements = signal<DemoAnnouncement[]>([]);
  readonly publicNews = signal<PublicArticle[]>([]);
  readonly publicArticle = signal<PublicArticle | null>(null);
  readonly newsState = signal<'loading' | 'ready' | 'error'>('loading');
  readonly banPlayerId = signal('');
  readonly banReasonText = signal('');
  readonly banTypeChoice = signal<'temporary' | 'permanent'>('temporary');
  readonly banDays = signal(7);
  readonly dashboardStats = signal({ players: 0, whitelisted: 0, pendingApplications: 0, suspendedAccounts: 0 });
  readonly assignableRoles = ['Admin', 'Supervisor', 'Moderator', 'Whitelisted Citizen', 'Citizen'];
  readonly roleChoice = signal('');
  readonly isOwner = computed(() => this.session.user()?.role === 'Owner');
  readonly applicationReviewReason = signal('');
  readonly banSearch = signal('');
  readonly banTypeFilter = signal<'all' | DemoBan['type']>('all');
  readonly banStatusFilter = signal<'all' | DemoBan['status']>('all');
  readonly banSort = signal<{ key: 'playerName' | 'startDate' | 'expiryDate'; direction: 'asc' | 'desc' }>({ key: 'startDate', direction: 'desc' });
  readonly unbanSearch = signal('');
  readonly unbanStatusFilter = signal<'all' | 'Pending' | 'Approved' | 'Rejected'>('all');
  readonly selectedUnbanRequest = signal<DemoUnbanRequest | null>(null);
  readonly banReviewReason = signal('');
  readonly submitting = signal(false);
  readonly authState = signal<'idle' | 'loading' | 'error' | 'denied' | 'unverified'>('idle');
  readonly auditSearch = signal('');
  readonly auditActionFilter = signal('all');
  readonly auditRoleFilter = signal('all');
  readonly auditDateFilter = signal('');
  readonly auditSort = signal<{ key: AuditSortKey; direction: 'asc' | 'desc' }>({ key: 'timestamp', direction: 'desc' });
  readonly auditPage = signal(1);
  readonly auditPageSize = 8;
  readonly selectedAuditEvent = signal<DemoAuditEvent | null>(null);
  readonly realAuditEvents = signal<DemoAuditEvent[]>([]);
  readonly auditLoadedPage = signal(0);
  readonly auditHasMore = signal(false);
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
  readonly orderSearch = signal('');
  readonly orderStatusFilter = signal<'all' | DemoOrderStatus>('all');
  readonly orderPaymentFilter = signal<'all' | DemoOrder['paymentStatus']>('all');
  readonly orderSort = signal<'date' | 'total'>('date');
  readonly selectedOrder = signal<DemoOrder | null>(null);
  readonly checkoutOrder = signal<DemoOrder | null>(null);
  readonly selectedPaymentMethod = signal<DemoPaymentMethod>('card-demo');
  readonly selectedPayment = signal<DemoPayment | null>(null);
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

  readonly whitelistForm = this.fb.group({
    characterName: ['', [Validators.required, Validators.minLength(3)]],
    age: [null as number | null, [Validators.required, Validators.min(18), Validators.max(99)]],
    experience: ['', [Validators.required, Validators.minLength(30)]],
    scenario: ['', [Validators.required, Validators.minLength(50)]],
    agree: [false, Validators.requiredTrue]
  });

  readonly checkoutForm = this.fb.group({
    fullName: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    discord: ['', Validators.required]
  });

  readonly settingsForm = this.fb.group({
    displayName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40)]],
    language: ['en' as 'en' | 'ar', Validators.required],
    density: ['comfortable' as 'comfortable' | 'compact', Validators.required],
    ticketUpdates: [true], ticketReplies: [true], orderUpdates: [true], paymentUpdates: [true], accountNotifications: [true], discordDemoNotifications: [true]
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

  readonly canManageNews = computed(() => ['Owner', 'Supervisor'].includes(this.session.user()?.role ?? ''));
  readonly realProducts = signal<ManagedProduct[]>([]);
  readonly shopCan = signal<ShopPermissions>({ create: false, edit: false, delete: false });
  // 'new' while creating, a product id while editing, null when the form is closed.
  readonly editingProductId = signal<string | null>(null);
  readonly productForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(80)]],
    category: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40)]],
    description: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]],
    price: ['', [Validators.required, priceValidator]],
    badge: ['', Validators.maxLength(20)],
    image: ['', [Validators.maxLength(500), Validators.pattern(HTTPS_URL_PATTERN)]],
    buyUrl: ['', [Validators.maxLength(500), Validators.pattern(HTTPS_URL_PATTERN)]],
    active: [false]
  });
  readonly canManageApplications = computed(() => ['Owner', 'Supervisor'].includes(this.session.user()?.role ?? ''));
  readonly canManageBans = computed(() => ['Owner', 'Supervisor'].includes(this.session.user()?.role ?? ''));
  readonly canManagePlayers = computed(() => false);
  readonly canViewStaffTickets = computed(() => this.ticketMode() === 'staff' && this.auth.canViewStaffTickets());
  readonly canViewStaffOrders = computed(() => this.page() === 'orders' && this.auth.canViewStaffOrders());
  readonly visibleOrders = computed(() => this.store.getVisibleOrders());
  readonly myOrders = computed(() => { const account = this.auth.currentAccount(); return account ? this.store.orders().filter(order => order.customerPlayerId === account.id) : []; });
  readonly orderNotifications = computed(() => this.store.getVisibleNotifications().filter(notification => !!notification.orderId));
  readonly myPayments = computed(() => { const account = this.auth.currentAccount(); return account ? this.store.getVisiblePayments(account).filter(payment => payment.customerPlayerId === account.id) : []; });
  readonly filteredOrders = computed(() => {
    const query = this.orderSearch().trim().toLowerCase();
    const status = this.orderStatusFilter();
    const payment = this.orderPaymentFilter();
    return this.visibleOrders().filter(order => (!query || `${order.reference} ${order.customerDisplayName} ${order.id}`.toLowerCase().includes(query)) && (status === 'all' || order.status === status) && (payment === 'all' || order.paymentStatus === payment)).sort((left, right) => this.orderSort() === 'total' ? right.total - left.total : right.createdAt.localeCompare(left.createdAt));
  });
  readonly selectedNews = signal<DemoNewsArticle | null>(null);
  readonly newsEditorMode = signal<'create' | 'edit'>('create');
  readonly newsPreview = signal(false);
  readonly selectedAnnouncement = signal<DemoAnnouncement | null>(null);
  readonly newsForm = this.fb.group({ title: ['', Validators.required], summary: ['', Validators.required], content: ['', Validators.required], category: ['Update', Validators.required], coverImage: [''], author: ['Nightmare Owner', Validators.required], publicationDate: ['2026-12-03', Validators.required], status: ['Draft', Validators.required] });
  readonly announcementForm = this.fb.group({ title: ['', Validators.required], message: ['', Validators.required], active: [true], startDate: [''], endDate: [''], showOnHome: [true], dismissible: [true] });
  readonly playerForm = this.fb.group({ name: ['', [Validators.required, Validators.minLength(2)]], characterName: [''], accountStatus: ['Active' as PlayerAccountStatus, Validators.required] });

  readonly playerRoles = computed(() => [...new Set(this.realPlayers().map(player => player.role))]);
  readonly filteredPlayers = computed(() => {
    return filterDemoPlayers(this.realPlayers(), this.playerSearch(), this.playerWhitelistFilter(), this.playerStatusFilter(), this.playerRoleFilter(), this.playerSort());
  });
  readonly pagedPlayers = computed(() => {
    const start = (this.playerPage() - 1) * this.playerPageSize;
    return this.filteredPlayers().slice(start, start + this.playerPageSize);
  });
  readonly playerPageCount = computed(() => Math.max(1, Math.ceil(this.filteredPlayers().length / this.playerPageSize)));
  readonly filteredApplications = computed(() => {
    const query = this.applicationSearch().trim().toLowerCase();
    const status = this.applicationStatusFilter();
    return this.realApplications().filter(application =>
      (!query || `${application.applicantName} ${application.discord} ${application.id}`.toLowerCase().includes(query))
      && (status === 'all' || application.status === status)
    );
  });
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
  readonly filteredAuditEvents = computed(() => filterAuditEvents(this.realAuditEvents(), this.auditSearch(), this.auditActionFilter(), this.auditRoleFilter(), this.auditDateFilter(), this.auditSort()));
  readonly pagedAuditEvents = computed(() => { const start = (this.auditPage() - 1) * this.auditPageSize; return this.filteredAuditEvents().slice(start, start + this.auditPageSize); });
  readonly auditPageCount = computed(() => Math.max(1, Math.ceil(this.filteredAuditEvents().length / this.auditPageSize)));
  readonly auditActionTypes = computed(() => [...new Set(this.realAuditEvents().map(event => event.actionType))]);
  readonly auditRoles = computed(() => [...new Set(this.realAuditEvents().map(event => event.actorRole))]);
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
  readonly notificationCategories = ['Account', 'Security', 'Whitelist', 'Applications', 'Bans', 'Support Tickets', 'Shop and Orders', 'Payments', 'Announcements', 'Server Status', 'System'] as const;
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
    return this.isAdmin && this.page() === 'announcements' && !this.canManageNews();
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
      orders: ['Orders & payments', 'Commerce overview', 'Demo orders only. No payment provider is connected.'],
      announcements: ['News', 'Community communication', 'Create, edit, publish and delete news articles. Homepage notices are managed below.'],
      audit: ['Audit logs', 'Administrative activity', 'Read-only journal of administrative actions recorded by the server.'],
      tickets: ['Support tickets', 'Help desk', 'Local player and staff support conversations.'],
      fivem: ['FiveM server', 'Server management', 'Read-only demo telemetry for the NIGHTMARE RP FiveM server.'],
      analytics: ['Admin analytics', 'Reports and insights', 'Aggregated insights calculated from available local demo records.'],
      payment: ['Demo payment', 'Choose a safe local simulation', 'No real payment provider is connected.'],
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
      orders: [
        { id: 'ORD-5021', cells: ['Alex Morgan', 'VIP Membership', '$14.99', '24 Nov 2026'], status: 'Demo paid' },
        { id: 'ORD-5020', cells: ['Sam Carter', 'Custom Number Plate', '$4.99', '23 Nov 2026'], status: 'Pending' }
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
    this.route.data.subscribe(data => { this.page.set((data['page'] as PageKey) || 'concept'); this.currentPath.set(this.routePath()); this.ticketMode.set((data['ticketMode'] as 'player' | 'staff') || 'player'); if (data['page'] === 'settings') this.loadSettings();  if (data['page'] === 'applications') this.loadApplications();  if (data['page'] === 'players') this.loadPlayers(); if (data['page'] === 'admin') this.loadDashboard(); if (data['page'] === 'audit') this.loadAuditLogs(1); if (data['page'] === 'shop-admin') this.loadManageProducts(); if (data['page'] === 'shop') this.publicShop.loadProducts(products => this.cart.keepOnly(products.map(item => item.slug))); if (data['page'] === 'cart' || data['page'] === 'checkout') this.loadCartProducts(); if (data['page'] === 'bans') { this.loadBans(); this.loadPlayers(); } if (data['page'] === 'news') this.loadPublicNews(); if (data['page'] === 'news-detail') this.loadPublicArticle(this.route.snapshot.paramMap.get('slug') || ''); if (data['page'] === 'announcements') { this.loadManageNews(); this.loadManageAnnouncements(); }});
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
      if (!this.store.updateUserPreferences({ language: values.language as 'en' | 'ar', density: values.density as 'comfortable' | 'compact', notifications: { ticketUpdates: !!values.ticketUpdates, ticketReplies: !!values.ticketReplies, orderUpdates: !!values.orderUpdates, paymentUpdates: !!values.paymentUpdates, accountNotifications: !!values.accountNotifications, discordDemoNotifications: !!values.discordDemoNotifications } }) || !this.auth.updateCurrentDisplayName(values.displayName ?? '')) return;
      if (previousName !== this.auth.currentAccount()?.name) this.store.recordAudit({ actorName: this.auth.currentAccount()?.name ?? previousName, actorRole: account.role, actionType: 'Display name changed', targetType: 'Account', targetId: account.id, description: 'Updated the local display name', previousValues: { displayName: previousName }, newValues: { displayName: this.auth.currentAccount()?.name }, status: 'Success' });
      this.language.setLanguage(values.language as 'en' | 'ar');
      this.applyDensity(values.density as 'comfortable' | 'compact');
      this.settingsSaved.set(true);
      this.modal.open({ title: this.tr('Settings saved', 'تم حفظ الإعدادات'), message: this.tr('Your supported local settings were saved for this demo account.', 'تم حفظ إعداداتك المحلية المدعومة لهذا الحساب التجريبي.'), tone: 'success' });
    } });
  }

  tr(en: string | number, ar: string | number): string {
    return String(this.language.currentLanguage() === 'ar' ? ar : en);
  }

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
  setOrderSearch(value: string): void { this.orderSearch.set(value); }
  setOrderStatusFilter(value: 'all' | DemoOrderStatus): void { this.orderStatusFilter.set(value); }
  setOrderPaymentFilter(value: 'all' | DemoOrder['paymentStatus']): void { this.orderPaymentFilter.set(value); }
  setOrderSort(value: 'date' | 'total'): void { this.orderSort.set(value); }
  setPaymentMethod(value: DemoPaymentMethod): void { this.selectedPaymentMethod.set(value); }
  beginDemoPayment(outcome: DemoPaymentOutcome): void {
    const order = this.checkoutOrder();
    if (!order) return;
    const payment = this.store.createDemoPayment(order.id, this.selectedPaymentMethod(), outcome);
    if (payment) {
      this.selectedPayment.set(payment);
      this.checkoutOrder.set(this.store.getOrder(order.id));
    }
  }
  retryDemoPayment(): void { this.selectedPayment.set(null); }
  openPayment(payment: DemoPayment): void { this.selectedPayment.set(this.store.getPayment(payment.id)); }
  paymentMethodLabel(method: DemoPaymentMethod): string { return method === 'card-demo' ? this.tr('Card Payment (Demo)', 'دفع بالبطاقة (تجريبي)') : this.tr('PayPal (Demo)', 'باي بال (تجريبي)'); }
  openOrder(order: DemoOrder): void { this.selectedOrder.set(this.store.getOrder(order.id)); }
  closeOrder(): void { this.selectedOrder.set(null); }
  requestOrderStatus(order: DemoOrder, status: DemoOrderStatus): void {
    if (!this.auth.canChangeOrderStatus()) return;
    this.modal.open({ title: this.tr('Change order status', 'تغيير حالة الطلب'), message: this.tr(`Change ${order.reference} to ${status}? This is a local demo update.`, `هل تريد تغيير ${order.reference} إلى ${status}؟ هذا تحديث تجريبي محلي.`), tone: 'warning', confirmLabel: this.tr('Confirm', 'تأكيد'), onConfirm: () => { if (this.store.updateOrderStatus(order.id, status)) this.selectedOrder.set(this.store.getOrder(order.id)); } });
  }
  setPlayerSearch(value: string): void { this.playerSearch.set(value); this.playerPage.set(1); }
  setPlayerWhitelistFilter(value: string): void { this.playerWhitelistFilter.set(value as 'all' | PlayerWhitelistStatus); this.playerPage.set(1); }
  setPlayerStatusFilter(value: string): void { this.playerStatusFilter.set(value as 'all' | PlayerAccountStatus); this.playerPage.set(1); }
  setPlayerRoleFilter(value: string): void { this.playerRoleFilter.set(value); this.playerPage.set(1); }
  setPlayerSort(key: PlayerSortKey): void {
    const current = this.playerSort();
    this.playerSort.set({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' });
  }
  setPlayerPage(page: number): void { this.playerPage.set(Math.min(Math.max(page, 1), this.playerPageCount())); }
  openPlayerDetails(player: DemoPlayer): void { this.roleChoice.set(''); this.selectedPlayer.set(player); this.playerEditMode.set(false); this.playerEditError.set(''); }
  closePlayerDetails(): void { this.selectedPlayer.set(null); this.playerEditMode.set(false); this.playerEditError.set(''); }
  openPlayerEdit(player: DemoPlayer): void {
    if (!this.canManagePlayers()) return;
    this.selectedPlayer.set(player);
    this.playerEditError.set('');
    this.playerForm.reset({ name: player.name, characterName: player.characterName ?? '', accountStatus: player.accountStatus });
    this.playerEditMode.set(true);
  }
  closePlayerEdit(): void { this.playerEditMode.set(false); this.playerEditError.set(''); }
  savePlayer(): void {
    const player = this.selectedPlayer();
    this.playerForm.markAllAsTouched();
    if (!player || !this.canManagePlayers() || this.playerForm.invalid) return;
    const changes = this.playerForm.getRawValue();
    this.modal.open({ title: 'Save player changes', message: `Apply the changes to ${player.name}?`, tone: 'warning', confirmLabel: 'Save changes', onConfirm: () => {
      if (!this.store.updatePlayer(player.id, { name: changes.name ?? '', characterName: changes.characterName ?? '', accountStatus: changes.accountStatus as PlayerAccountStatus })) {
        this.playerEditError.set('The player changes could not be saved.');
        return;
      }
      const updated = this.store.players().find(item => item.id === player.id) ?? null;
      this.selectedPlayer.set(updated);
      this.playerEditMode.set(false);
      this.modal.open({ title: 'Player updated', message: 'The player information and audit event were saved locally.', tone: 'success' });
    } });
  }
  playerHistory(player: DemoPlayer): PlayerHistoryEntry[] { return aggregatePlayerHistory(player, this.store.applications(), this.store.bans(), this.store.unbanRequests(), this.store.getVisibleAuditEvents()); }
  playerApplications(player: DemoPlayer): number { return this.store.applications().filter(application => application.playerId === player.id).length; }
  playerBans(player: DemoPlayer): DemoBan[] { return this.store.bans().filter(ban => ban.playerId === player.id); }
  playerAuditCount(player: DemoPlayer): number { return this.store.getVisibleAuditEvents().filter(event => this.playerRelatedAuditEvent(event, player)).length; }
  playerBanStatus(player: DemoPlayer): string { const bans = this.playerBans(player); return bans.find(ban => ban.status === 'Active')?.status ?? bans[0]?.status ?? 'Unavailable'; }
  private playerRelatedAuditEvent(event: DemoAuditEvent, player: DemoPlayer): boolean {
    return event.targetType === 'Player' && event.targetId === player.id
      || event.targetType === 'Application' && this.store.applications().some(application => application.id === event.targetId && application.playerId === player.id)
      || event.targetType === 'Ban' && this.store.bans().some(ban => ban.id === event.targetId && ban.playerId === player.id)
      || event.targetType === 'UnbanRequest' && this.store.unbanRequests().some(request => request.id === event.targetId && request.playerId === player.id);
  }
  setApplicationSearch(value: string): void { this.applicationSearch.set(value); }
  setApplicationStatusFilter(value: string): void { this.applicationStatusFilter.set(value as 'all' | DemoApplication['status']); }
  openApplicationDetails(application: DemoApplication): void { this.selectedApplication.set(application); this.applicationReviewReason.set(application.notes); }
  closeApplicationDetails(): void { this.selectedApplication.set(null); this.applicationReviewReason.set(''); }
  setApplicationReviewReason(value: string): void { this.applicationReviewReason.set(value); }
  setBanSearch(value: string): void { this.banSearch.set(value); }
  setBanTypeFilter(value: string): void { this.banTypeFilter.set(value as 'all' | DemoBan['type']); }
  setBanStatusFilter(value: string): void { this.banStatusFilter.set(value as 'all' | DemoBan['status']); }
  setBanSort(key: 'playerName' | 'startDate' | 'expiryDate'): void { const current = this.banSort(); this.banSort.set({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }); }
  setUnbanSearch(value: string): void { this.unbanSearch.set(value); }
  setUnbanStatusFilter(value: string): void { this.unbanStatusFilter.set(value as 'all' | 'Pending' | 'Approved' | 'Rejected'); }
  setAuditSearch(value: string): void { this.auditSearch.set(value); this.auditPage.set(1); }
  setAuditActionFilter(value: string): void { this.auditActionFilter.set(value); this.auditPage.set(1); }
  setAuditRoleFilter(value: string): void { this.auditRoleFilter.set(value); this.auditPage.set(1); }
  setAuditDateFilter(value: string): void { this.auditDateFilter.set(value); this.auditPage.set(1); }
  setAuditSort(key: AuditSortKey): void { const current = this.auditSort(); this.auditSort.set({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }); }
  setAuditPage(page: number): void { this.auditPage.set(Math.min(Math.max(page, 1), this.auditPageCount())); }
  openAuditDetails(event: DemoAuditEvent): void { this.selectedAuditEvent.set(event); }
  closeAuditDetails(): void { this.selectedAuditEvent.set(null); }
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
    if (!this.canManageNews() || !['title', 'summary', 'content', 'category', 'status'].every(key => this.newsForm.get(key)?.valid)) return;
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
    const request = editing
      ? this.http.patch(`${API_URL}/news/${editing}`, body, { withCredentials: true })
      : this.http.post(`${API_URL}/news`, body, { withCredentials: true });
    request.subscribe({
      next: () => {
        this.closeNewsEditor();
        this.loadManageNews();
        this.modal.open({ title: 'News article saved', message: body.status === 'published' ? 'The article is published.' : 'The article was saved as a draft.', tone: 'success' });
      },
      error: (error: HttpErrorResponse) => this.modal.open({ title: 'Article not saved', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
    });
  }
  requestDeleteNews(article: DemoNewsArticle): void {
    if (!this.canManageNews()) return;
    this.modal.open({
      title: 'Delete news article',
      message: `Delete “${article.title}”? This cannot be undone.`,
      tone: 'warning',
      confirmLabel: 'Delete',
      onConfirm: () => this.http
        .delete(`${API_URL}/news/${article.id}`, { withCredentials: true })
        .subscribe({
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
    if (this.announcementForm.invalid || !this.canManageNews()) return;
    const value = this.announcementForm.getRawValue();
    const body = { title: (value.title ?? '').trim(), message: (value.message ?? '').trim(), active: !!value.active, showOnHome: !!value.showOnHome, dismissible: !!value.dismissible, startDate: value.startDate ?? '', endDate: value.endDate ?? '' };
    const id = this.selectedAnnouncement()?.id;
    const request = id && id !== 'new'
      ? this.http.patch(`${API_URL}/announcements/${id}`, body, { withCredentials: true })
      : this.http.post(`${API_URL}/announcements`, body, { withCredentials: true });
    request.subscribe({
      next: () => {
        this.closeAnnouncementEditor();
        this.loadManageAnnouncements();
        this.modal.open({ title: 'Announcement saved', message: body.active ? 'The announcement is live on the homepage (within its dates).' : 'The announcement was saved but is not active.', tone: 'success' });
      },
      error: (error: HttpErrorResponse) => this.modal.open({ title: 'Announcement not saved', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
    });
  }
  requestDeleteAnnouncement(announcement: DemoAnnouncement): void {
    if (!this.canManageNews()) return;
    this.modal.open({
      title: 'Delete announcement',
      message: `Delete “${announcement.title}”? This cannot be undone.`,
      tone: 'warning',
      confirmLabel: 'Delete',
      onConfirm: () => this.http
        .delete(`${API_URL}/announcements/${announcement.id}`, { withCredentials: true })
        .subscribe({
          next: () => { this.loadManageAnnouncements(); this.modal.open({ title: 'Announcement deleted', message: 'The announcement was deleted.', tone: 'success' }); },
          error: (error: HttpErrorResponse) => this.modal.open({ title: 'Announcement not deleted', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
        })
    });
  }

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

  requestApplicationDecision(application: DemoApplication, decision: 'Approved' | 'Rejected'): void {
    if (!this.canManageApplications()) return;
    const reason = this.applicationReviewReason().trim();
    if (decision === 'Rejected' && !reason) {
      this.modal.open({ title: 'Rejection reason required', message: 'Enter a reason in the review notes field before rejecting this application.', tone: 'warning' });
      return;
    }
    this.modal.open({
      title: `${decision} application`,
      message: `Confirm ${decision.toLowerCase()}ing ${application.applicantName}'s whitelist application?`,
      tone: decision === 'Approved' ? 'success' : 'warning',
      confirmLabel: decision,
      onConfirm: () => this.commitApplicationDecision(application.id, decision, reason)
    });
  }

  canChangeRole(player: DemoPlayer): boolean {
    return this.isOwner() && player.role !== 'Owner' && player.id !== this.session.user()?.id;
  }

  changePlayerRole(player: DemoPlayer): void {
    const role = this.roleChoice();
    if (!this.canChangeRole(player) || !role || role === player.role) return;

    this.modal.open({
      title: 'Change role',
      message: `Change ${player.name}'s role from ${player.role} to ${role}?`,
      tone: 'warning',
      confirmLabel: 'Change role',
      onConfirm: () => this.http
        .patch(`${API_URL}/players/${player.id}/role`, { role }, { withCredentials: true })
        .subscribe({
          next: () => {
            this.selectedPlayer.set(null);
            this.roleChoice.set('');
            this.loadPlayers();
            this.modal.open({ title: 'Role changed', message: `${player.name} is now ${role}.`, tone: 'success' });
          },
          error: (error: HttpErrorResponse) => this.modal.open({ title: 'Role not changed', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
        })
    });
  }

    private loadPublicNews(): void {
    this.newsState.set('loading');
    this.http.get<{ articles: PublicArticle[] }>(`${API_URL}/news`).subscribe({
      next: response => { this.publicNews.set(response.articles); this.newsState.set('ready'); },
      error: () => this.newsState.set('error')
    });
  }

    private loadPublicArticle(slug: string): void {
    this.newsState.set('loading');
    this.publicArticle.set(null);
    this.http.get<{ article: PublicArticle }>(`${API_URL}/news/article/${encodeURIComponent(slug)}`).subscribe({
      next: response => { this.publicArticle.set(response.article); this.newsState.set('ready'); },
      error: () => this.newsState.set('error')
    });
  }

    private loadManageAnnouncements(): void {
    this.http
      .get<{ announcements: DemoAnnouncement[] }>(`${API_URL}/announcements/manage`, { withCredentials: true })
      .subscribe({
        next: response => this.realAnnouncements.set(response.announcements),
        error: () => this.realAnnouncements.set([])
      });
  }

    private loadManageNews(): void {
    this.http
      .get<{ articles: (PublicArticle & { id: string; status: 'draft' | 'published' })[] }>(`${API_URL}/news/manage`, { withCredentials: true })
      .subscribe({
        next: response => this.realNews.set(response.articles.map(item => ({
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
        }))),
        error: () => this.modal.open({ title: 'Could not load news', message: 'Log in with Discord again and refresh the page.', tone: 'warning' })
      });
  }

  // Page 1 replaces the list; later pages add older events at the end.
  loadAuditLogs(page: number): void {
    this.http
      .get<{ page: number; hasMore: boolean; logs: { id: string; isSystem: boolean; actorName: string | null; actorRole: string; actionType: string; targetType: string; targetId: string; description: string; previousValues: Record<string, string> | null; newValues: Record<string, string> | null; timestamp: string }[] }>(`${API_URL}/audit-logs`, { params: { page }, withCredentials: true })
      .subscribe({
        next: response => {
          const events: DemoAuditEvent[] = response.logs.map(item => ({
            id: item.id,
            actorName: item.isSystem ? this.tr('System', 'النظام') : item.actorName ?? this.tr('Deleted account', 'حساب محذوف'),
            actorRole: item.isSystem ? this.tr('System', 'النظام') : item.actorRole,
            actionType: item.actionType,
            targetType: item.targetType,
            targetId: item.targetId,
            description: item.description,
            timestamp: item.timestamp,
            previousValues: item.previousValues ?? undefined,
            newValues: item.newValues ?? undefined,
            status: 'Success'
          }));
          this.realAuditEvents.update(current => (page === 1 ? events : [...current, ...events]));
          this.auditLoadedPage.set(response.page);
          this.auditHasMore.set(response.hasMore);
          if (page === 1) this.auditPage.set(1);
        },
        error: () => this.modal.open({ title: 'Could not load audit logs', message: 'Log in with Discord again and refresh the page.', tone: 'warning' })
      });
  }

  loadOlderAuditLogs(): void { this.loadAuditLogs(this.auditLoadedPage() + 1); }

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
            this.loadPlayers();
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
            this.loadPlayers();
            this.modal.open({ title: 'Ban lifted', message: `${ban.playerName} can log in again.`, tone: 'success' });
          },
          error: (error: HttpErrorResponse) => this.modal.open({ title: 'Ban not lifted', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
        })
    });
  }

    private loadDashboard(): void {
    this.http
      .get<{ stats: { players: number; whitelisted: number; pendingApplications: number; suspendedAccounts: number } }>(`${API_URL}/dashboard/stats`, { withCredentials: true })
      .subscribe({
        next: response => this.dashboardStats.set(response.stats),
        error: () => this.modal.open({ title: 'Could not load the dashboard', message: 'Log in with Discord again and refresh the page.', tone: 'warning' })
      });
  }

    private loadPlayers(): void {
    this.http
      .get<{ players: { id: string; username: string; displayName: string; role: string; accountStatus: string; whitelistStatus: string; createdAt?: string }[] }>(`${API_URL}/players`, { withCredentials: true })
      .subscribe({
        next: response => {
          this.realPlayers.set(response.players.map(item => ({
            id: item.id,
            name: item.displayName,
            discord: item.username,
            citizenId: '—',
            registeredAt: item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '—',
            whitelistStatus: item.whitelistStatus === 'approved' ? 'Whitelisted' : item.whitelistStatus === 'pending' ? 'Pending' : 'Not whitelisted',
            accountStatus: item.accountStatus === 'active' ? 'Active' : 'Suspended',
            role: item.role,
            lastActivity: '—',
            whitelistHistory: [],
            moderationHistory: []
          })));
        },
        error: () => this.modal.open({ title: 'Could not load players', message: 'Log in with Discord again and refresh the page.', tone: 'warning' })
      });
  }

    private loadApplications(): void {
    this.http
      .get<{ applications: { id: string; username: string | null; displayName: string | null; characterName: string; age?: number; experience: string; scenario?: string; status: 'pending' | 'approved' | 'rejected'; reviewNotes: string; reviewer: string | null; reviewedAt: string | null; createdAt: string }[] }>(`${API_URL}/whitelist/applications`, { withCredentials: true })
      .subscribe({
        next: response => {
          this.realApplications.set(response.applications.map(item => {
            const status: DemoApplication['status'] = item.status === 'approved' ? 'Approved' : item.status === 'rejected' ? 'Rejected' : 'Pending';
            return {
              id: item.id,
              playerId: '',
              applicantName: item.displayName ?? 'Unknown',
              discord: item.username ?? '',
              applicationDate: new Date(item.createdAt).toLocaleString(),
              status,
              reviewer: item.reviewer ?? '—',
              reviewDate: item.reviewedAt ? new Date(item.reviewedAt).toLocaleString() : '—',
              decision: status === 'Pending' ? '—' : status,
              notes: item.reviewNotes,
              answers: { characterName: item.characterName, age: String(item.age ?? '—'), experience: item.experience, scenario: item.scenario ?? '—', agreement: 'Accepted' }
            };
          }));
        },
        error: () => this.modal.open({ title: 'Could not load applications', message: 'Log in with Discord again and refresh the page.', tone: 'warning' })
      });
  }

  private commitApplicationDecision(id: string, decision: 'Approved' | 'Rejected', notes: string): void {
    const action = decision === 'Approved' ? 'approve' : 'reject';

    this.http
      .post(`${API_URL}/whitelist/applications/${id}/${action}`, { notes }, { withCredentials: true })
      .subscribe({
        next: () => {
          this.closeApplicationDetails();
          this.loadApplications();
          this.session.load();
          this.modal.open({ title: `Application ${decision.toLowerCase()}`, message: 'The decision was saved.', tone: 'success' });
        },
                error: (error: HttpErrorResponse) => this.modal.open({ title: 'Decision not saved', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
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

  createNews(): void {
    this.openNewsEditor();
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

  // Real shop admin. Buttons follow shopCan (sent by the server); the server checks again.
  private loadManageProducts(): void {
    this.http
      .get<{ products: ManagedProduct[]; can: ShopPermissions }>(`${API_URL}/shop/manage`, { withCredentials: true })
      .subscribe({
        next: response => { this.realProducts.set(response.products); this.shopCan.set(response.can); },
        error: () => this.modal.open({ title: 'Could not load products', message: 'Log in with Discord again and refresh the page.', tone: 'warning' })
      });
  }

  priceLabel(cents: number): string { return `$${centsToDollars(cents)}`; }

  openProductEditor(product?: ManagedProduct): void {
    this.editingProductId.set(product ? product.id : 'new');
    this.productForm.reset(product
      ? { name: product.name, category: product.category, description: product.description, price: centsToDollars(product.price), badge: product.badge, image: product.image, buyUrl: product.buyUrl, active: product.active }
      : { name: '', category: '', description: '', price: '', badge: '', image: '', buyUrl: '', active: false });
  }

  closeProductEditor(): void { this.editingProductId.set(null); }

  saveProduct(): void {
    this.productForm.markAllAsTouched();
    const editing = this.editingProductId();
    const value = this.productForm.getRawValue();
    // The one place where the typed dollars become whole cents.
    const price = dollarsToCents(value.price);
    if (!editing || this.productForm.invalid || price === null) return;
    if (editing === 'new' ? !this.shopCan().create : !this.shopCan().edit) return;

    const body = {
      name: value.name.trim(),
      category: value.category.trim(),
      description: value.description.trim(),
      price,
      badge: value.badge.trim(),
      image: value.image.trim(),
      buyUrl: value.buyUrl.trim(),
      active: value.active
    };
    const request = editing === 'new'
      ? this.http.post(`${API_URL}/shop`, body, { withCredentials: true })
      : this.http.patch(`${API_URL}/shop/${editing}`, body, { withCredentials: true });
    request.subscribe({
      next: () => {
        this.closeProductEditor();
        this.loadManageProducts();
        this.modal.open({ title: 'Product saved', message: body.active ? 'The product is visible in the shop.' : 'The product is saved but hidden from the shop.', tone: 'success' });
      },
      error: (error: HttpErrorResponse) => this.modal.open({ title: 'Product not saved', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
    });
  }

  requestDeleteProduct(product: ManagedProduct): void {
    if (!this.shopCan().delete) return;
    this.modal.open({
      title: 'Delete product',
      message: `Delete “${product.name}”? This cannot be undone.`,
      tone: 'warning',
      confirmLabel: 'Delete',
      onConfirm: () => this.http
        .delete(`${API_URL}/shop/${product.id}`, { withCredentials: true })
        .subscribe({
          next: () => { this.closeProductEditor(); this.loadManageProducts(); this.modal.open({ title: 'Product deleted', message: 'The product was deleted.', tone: 'success' }); },
          error: (error: HttpErrorResponse) => this.modal.open({ title: 'Product not deleted', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
        })
    });
  }

      submitWhitelist(): void {
    this.whitelistForm.markAllAsTouched();
    if (this.whitelistForm.invalid || this.sendingApplication()) return;
    this.sendingApplication.set(true);

    this.http
      .post(`${API_URL}/whitelist/applications`, this.whitelistForm.getRawValue(), { withCredentials: true })
      .subscribe({
        next: () => {
          this.sendingApplication.set(false);
          this.whitelistForm.reset();
          this.session.load();
          this.modal.open({ title: this.tr('Application submitted', 'تم إرسال الطلب'), message: this.tr('Your application is waiting for staff review.', 'طلبك في انتظار مراجعة الإدارة.'), tone: 'success' });
        },
        error: (error: HttpErrorResponse) => {
          this.sendingApplication.set(false);
          const message = error.status === 401 ? this.tr('Please log in with Discord first.', 'يرجى تسجيل الدخول عبر ديسكورد أولاً.')
            : error.status === 409 ? this.tr('You already have a pending or approved application.', 'لديك طلب قيد المراجعة أو مقبول بالفعل.')
            : error.status === 400 ? this.tr('Check your answers and their length.', 'تحقق من إجاباتك وطولها.')
            : this.tr('Could not send the application.', 'تعذر إرسال الطلب.');
          this.modal.open({ title: this.tr('Application not sent', 'لم يتم إرسال الطلب'), message, tone: 'warning' });
        }
      });
  }

  submitCheckout(): void {
    this.checkoutForm.markAllAsTouched();
    if (this.checkoutForm.invalid || this.store.cart().length === 0) return;
    const order = this.store.createOrder();
    if (!order) {
      this.modal.open({ title: this.tr('Order could not be created', 'تعذر إنشاء الطلب'), message: this.tr('The cart contains an invalid or unavailable product. No payment was processed and your cart was preserved.', 'تحتوي السلة على منتج غير صالح أو غير متاح. لم تتم معالجة أي دفعة وتم الحفاظ على السلة.'), tone: 'warning' });
      return;
    }
    this.checkoutOrder.set(order);
    this.selectedPayment.set(null);
    this.selectedPaymentMethod.set('card-demo');
    this.router.navigateByUrl('/payment');
    this.store.clearCart();
  }

  setAuthState(state: 'loading' | 'error' | 'denied' | 'unverified'): void {
    this.authState.set(state);
  }

  demoAction(label: string): void {
    if (this.page() === 'announcements' && !this.auth.canManageNews() && ['Create new record', 'Edit record', 'Delete record'].includes(label)) return;
    this.modal.open({ title: this.tr(label, label), message: this.tr(label + ' is a preview action. No backend request was made and no data was changed on a server.', 'هذا إجراء تجريبي. لم يتم إرسال طلب إلى الخادم ولم يتم تغيير أي بيانات على خادم.'), tone: 'info' });
  }

  private routePath(): string {
    return '/' + this.route.snapshot.url.map(segment => segment.path).join('/');
  }

  get isAdmin(): boolean {
    return ['admin','players','applications','bans','roles','shop-admin','vehicles','businesses','houses','orders','announcements','audit','tickets','fivem','analytics','integrations'].includes(this.page());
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
      orders: ['Customer', 'Item', 'Total', 'Date'],
      announcements: ['Announcement', 'Audience', 'Date'],
      audit: ['Actor', 'Action', 'Timestamp']
      ,tickets: ['Reference', 'Subject', 'Creator', 'Updated']
    };
    return map[this.page()] ?? [];
  }

  readonly rules = [
    ['Respect & conduct', 'Treat every player with respect. Harassment, discrimination, threats and disruptive behaviour are not acceptable.'],
    ['Roleplay integrity', 'Stay in character during active scenes. Do not use out-of-character knowledge to influence your character’s decisions.'],
    ['Value of life', 'Act with a realistic regard for your character’s safety and the consequences of dangerous situations.'],
    ['Fair play', 'Exploits, cheating, abuse of bugs and unauthorized third-party advantages are prohibited.'],
    ['Staff & reports', 'Follow reasonable staff instructions and use the appropriate reporting channels for disputes.']
  ];

  readonly activities = [
    ['01', 'Emergency services', 'Work with other citizens in structured public-service roleplay.'],
    ['02', 'Businesses', 'Build a company, manage a team and create opportunities in the city.'],
    ['03', 'Street stories', 'Create character-driven stories and meaningful relationships.'],
    ['04', 'Community events', 'Take part in scheduled activities and server-wide experiences.']
  ];

  get newsItems(): string[][] {
    return this.publishedNews().map(article => [article.title, article.date, article.summary]);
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
    ['/admin/orders', 'Orders & payments', 'Order records', 'receipt', 'orders'],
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
