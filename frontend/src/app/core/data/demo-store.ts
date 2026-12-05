import { Injectable, computed, inject, signal } from '@angular/core';
import { DemoAuthService, DemoRole, PermissionAction, PermissionModule } from '../auth/demo-auth.service';

export interface DemoProduct {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  badge?: string;
  image?: string;
}

export type DemoOrderStatus = 'Pending' | 'Processing' | 'Completed' | 'Cancelled';
export type DemoPaymentStatus = 'Not Paid' | 'Pending' | 'Successful (Demo)' | 'Failed (Demo)' | 'Cancelled (Demo)' | 'Refunded (Demo)';
export interface DemoOrderItem { productId: string; productName: string; quantity: number; unitPrice: number; subtotal: number; }
export interface DemoOrder { id: string; reference: string; customerPlayerId: string; customerDisplayName: string; customerDiscord?: string; items: DemoOrderItem[]; subtotal: number; discount: number; total: number; currency: 'USD'; status: DemoOrderStatus; paymentStatus: DemoPaymentStatus; createdAt: string; updatedAt: string; staffNotes?: string; }
export type DemoPaymentMethod = 'card-demo' | 'paypal-demo';
export type DemoPaymentOutcome = 'success' | 'failure' | 'cancelled';
export type DemoPaymentRecordStatus = 'Pending' | 'Successful (Demo)' | 'Failed (Demo)' | 'Cancelled (Demo)';
export interface DemoPayment { id: string; reference: string; orderId: string; customerPlayerId: string; method: DemoPaymentMethod; amount: number; currency: 'USD'; status: DemoPaymentRecordStatus; createdAt: string; updatedAt: string; failureReason?: string; }

export interface DemoNewsArticle {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content: string;
  category: 'Update' | 'Event' | 'Announcement';
  coverImage: string;
  author: string;
  publicationDate: string;
  status: 'Draft' | 'Published';
  date: string;
  description: string;
}

export interface DemoAnnouncement {
  id: string;
  title: string;
  message: string;
  active: boolean;
  startDate: string;
  endDate: string;
  showOnHome: boolean;
  dismissible: boolean;
}

export type DemoAuditStatus = 'Success' | 'Failure';
export interface DemoAuditEvent {
  id: string;
  actorName: string;
  actorRole: string;
  actionType: string;
  targetType: string;
  targetId: string;
  description: string;
  timestamp: string;
  previousValues?: object;
  newValues?: object;
  status: DemoAuditStatus;
}

export type DemoTicketCategory = 'General Support' | 'Player Report' | 'Bug Report' | 'Ban Appeal' | 'Technical Support' | 'Other';
export type DemoTicketPriority = 'Low' | 'Normal' | 'High' | 'Urgent';
export type DemoTicketStatus = 'Open' | 'In Progress' | 'Waiting for Player' | 'Waiting for Staff' | 'Closed';
export interface DemoTicketMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  senderType: 'Player' | 'Staff';
  body: string;
  createdAt: string;
}
export interface DemoTicket {
  id: string;
  reference: string;
  subject: string;
  description: string;
  category: DemoTicketCategory;
  priority: DemoTicketPriority;
  status: DemoTicketStatus;
  creatorPlayerId: string;
  creatorDisplayName: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
  messages: DemoTicketMessage[];
}
export interface DemoNotification {
  id: string;
  recipientAccountId: string;
  ticketId?: string;
  orderId?: string;
  paymentId?: string;
  category?: DemoNotificationCategory;
  type: 'Ticket created' | 'Ticket reply' | 'Ticket status' | 'Ticket assignment' | 'Order created' | 'Order status' | 'Order completed' | 'Order cancelled' | 'Payment succeeded' | 'Payment failed' | 'Payment cancelled' | 'Whitelist status' | 'Ban status';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}
export type DemoNotificationCategory = 'Account' | 'Security' | 'Whitelist' | 'Applications' | 'Bans' | 'Support Tickets' | 'Shop and Orders' | 'Payments' | 'Announcements' | 'Server Status' | 'System';

export type PlayerWhitelistStatus = 'Whitelisted' | 'Pending' | 'Not whitelisted';
export type PlayerAccountStatus = 'Active' | 'Pending' | 'Suspended' | 'Inactive';

export interface DemoPlayer {
  id: string;
  name: string;
  characterName?: string;
  discord: string;
  discordId?: string;
  citizenId: string;
  registeredAt: string;
  whitelistStatus: PlayerWhitelistStatus;
  accountStatus: PlayerAccountStatus;
  role: string;
  lastActivity: string;
  avatar?: string;
  whitelistHistory: string[];
  moderationHistory: string[];
}

export type DemoApplicationStatus = 'Pending' | 'Approved' | 'Rejected';
export interface DemoApplication {
  id: string;
  playerId: string;
  applicantName: string;
  discord: string;
  applicationDate: string;
  status: DemoApplicationStatus;
  reviewer: string;
  reviewDate: string;
  decision: string;
  notes: string;
  answers: { characterName: string; age: string; experience: string; scenario: string; agreement: string };
}

export type DemoBanType = 'Temporary' | 'Permanent';
export type DemoBanStatus = 'Active' | 'Lifted' | 'Expired';
export interface DemoBan {
  id: string;
  playerId: string;
  playerName: string;
  discord: string;
  reason: string;
  type: DemoBanType;
  startDate: string;
  expiryDate: string;
  staffMember: string;
  status: DemoBanStatus;
}

export type UnbanRequestStatus = 'Pending' | 'Approved' | 'Rejected';
export interface DemoUnbanRequest {
  id: string;
  banId: string;
  playerId: string;
  applicant: string;
  reason: string;
  submissionDate: string;
  status: UnbanRequestStatus;
  reviewer: string;
  reviewDate: string;
  decisionNotes: string;
}

export interface DemoBanHistoryRecord {
  id: string;
  banId: string;
  action: 'Ban issued' | 'Unban approved' | 'Unban rejected';
  actor: string;
  date: string;
  notes: string;
}

export interface CartItem {
  product: DemoProduct;
  quantity: number;
}

export interface DemoUserPreferences {
  theme: 'dark';
  density: 'comfortable' | 'compact';
  language: 'en' | 'ar';
  notifications: { ticketUpdates: boolean; ticketReplies: boolean; orderUpdates: boolean; paymentUpdates: boolean; accountNotifications: boolean; discordDemoNotifications: boolean };
}

@Injectable({ providedIn: 'root' })
export class DemoStore {
  private readonly auth = inject(DemoAuthService);
  private readonly playerStorageKey = 'nightmare-rp.local-demo-players';
  private readonly applicationStorageKey = 'nightmare-rp.local-demo-applications';
  private readonly banStorageKey = 'nightmare-rp.local-demo-bans';
  private readonly unbanStorageKey = 'nightmare-rp.local-demo-unban-requests';
  private readonly banHistoryStorageKey = 'nightmare-rp.local-demo-ban-history';
  private readonly newsStorageKey = 'nightmare-rp.local-demo-news';
  private readonly announcementStorageKey = 'nightmare-rp.local-demo-announcements';
  private readonly dismissedAnnouncementStorageKey = 'nightmare-rp.local-demo-dismissed-announcements';
  private readonly auditStorageKey = 'nightmare-rp.local-demo-audit';
  private readonly ticketStorageKey = 'nightmare-rp.local-demo-tickets';
  private readonly notificationStorageKey = 'nightmare-rp.local-demo-notifications';
  private readonly orderStorageKey = 'nightmare-rp.local-demo-orders';
  private readonly paymentStorageKey = 'nightmare-rp.local-demo-payments';
  private readonly userPreferencesStorageKey = 'nightmare-rp.local-demo-user-preferences';

  private readonly productState = signal<DemoProduct[]>([
    { id: 'vip', name: 'VIP Membership', category: 'Memberships', description: 'A premium supporter rank with exclusive community perks.', price: 14.99, badge: 'Popular' },
    { id: 'premium', name: 'Premium Membership', category: 'Memberships', description: 'An elevated supporter package for dedicated citizens.', price: 24.99, badge: 'Best value' },
    { id: 'vehicle-slot', name: 'Additional Vehicle Slot', category: 'Utilities', description: 'A demo entitlement for an additional personal vehicle slot.', price: 7.50 },
    { id: 'custom-plate', name: 'Custom Number Plate', category: 'Cosmetics', description: 'Personalize a vehicle plate with a custom look.', price: 4.99 },
    { id: 'starter-pack', name: 'Starter Supporter Pack', category: 'Bundles', description: 'A small collection of cosmetic supporter benefits.', price: 9.99 }
  ]);

  get products(): DemoProduct[] { return this.productState(); }

  readonly newsArticles = signal<DemoNewsArticle[]>(this.restoreNewsArticles());
  readonly announcements = signal<DemoAnnouncement[]>(this.restoreAnnouncements());
  readonly auditEvents = signal<DemoAuditEvent[]>(this.restoreAuditEvents());
  readonly tickets = signal<DemoTicket[]>(this.restoreTickets());
  readonly notifications = signal<DemoNotification[]>(this.restoreNotifications());
  readonly orders = signal<DemoOrder[]>(this.restoreOrders());
  readonly payments = signal<DemoPayment[]>(this.restorePayments());
  private readonly userPreferences = signal<Record<string, DemoUserPreferences>>(this.restoreUserPreferences());

  readonly players = signal<DemoPlayer[]>(this.restorePlayers());
  readonly applications = signal<DemoApplication[]>(this.restoreApplications());
  readonly bans = signal<DemoBan[]>(this.restoreBans());
  readonly unbanRequests = signal<DemoUnbanRequest[]>(this.restoreUnbanRequests());
  readonly banHistory = signal<DemoBanHistoryRecord[]>(this.restoreBanHistory());

  readonly cart = signal<CartItem[]>([]);
  readonly cartCount = computed(() => this.cart().reduce((sum, item) => sum + item.quantity, 0));
  readonly cartTotal = computed(() => this.cart().reduce((sum, item) => sum + item.product.price * item.quantity, 0));
  readonly lastOrder = signal<string | null>(null);
  readonly whitelistStatus = signal<'Not submitted' | 'Pending review'>('Not submitted');

  getUserPreferences(accountId = this.auth.currentAccount()?.id): DemoUserPreferences | null {
    const account = this.auth.currentAccount();
    if (!account || !accountId || account.id !== accountId) return null;
    return this.userPreferences()[account.id] ?? this.defaultUserPreferences();
  }

  updateUserPreferences(changes: Omit<Partial<DemoUserPreferences>, 'notifications'> & { notifications?: Partial<DemoUserPreferences['notifications']> }): boolean {
    const account = this.auth.currentAccount();
    const current = account ? this.getUserPreferences(account.id) : null;
    if (!account || !current) return false;
    const next: DemoUserPreferences = {
      theme: 'dark',
      density: changes.density === 'compact' ? 'compact' : changes.density === 'comfortable' ? 'comfortable' : current.density,
      language: changes.language === 'ar' ? 'ar' : changes.language === 'en' ? 'en' : current.language,
      notifications: { ...current.notifications, ...(changes.notifications ?? {}) }
    };
    const previous = this.userPreferences()[account.id] ?? this.defaultUserPreferences();
    this.userPreferences.update(items => ({ ...items, [account.id]: next }));
    this.saveUserPreferences();
    if (JSON.stringify(previous) !== JSON.stringify(next)) this.recordAudit({ actorName: account.name, actorRole: account.role, actionType: 'User settings updated', targetType: 'Account', targetId: account.id, description: 'Updated local account preferences', previousValues: { density: previous.density, language: previous.language, notifications: previous.notifications }, newValues: { density: next.density, language: next.language, notifications: next.notifications }, status: 'Success' });
    return true;
  }

  getVisibleOrders(account = this.auth.currentAccount()): DemoOrder[] {
    if (!account || !this.auth.canViewOwnOrders(account)) return [];
    return this.auth.canViewStaffOrders(account) ? this.orders() : this.orders().filter(order => order.customerPlayerId === account.id);
  }

  getOrder(id: string, account = this.auth.currentAccount()): DemoOrder | null {
    return this.getVisibleOrders(account).find(order => order.id === id) ?? null;
  }

  createOrder(): DemoOrder | null {
    const account = this.auth.currentAccount();
    if (!account || !this.auth.canCreateOrders(account) || !this.cart().length) return null;
    const sourceSignature = this.cart().map(item => `${item.product.id}:${item.quantity}`).sort().join('|');
    const duplicate = this.orders().find(order => order.customerPlayerId === account.id && order.items.map(item => `${item.productId}:${item.quantity}`).sort().join('|') === sourceSignature && Date.now() - Date.parse(order.createdAt) < 5000);
    if (duplicate) return duplicate;
    const items: DemoOrderItem[] = [];
    for (const cartItem of this.cart()) {
      const product = this.products.find(item => item.id === cartItem.product.id);
      if (!product || !Number.isInteger(cartItem.quantity) || cartItem.quantity < 1 || cartItem.quantity > 99 || !Number.isFinite(product.price) || product.price < 0) return null;
      items.push({ productId: product.id, productName: product.name, quantity: cartItem.quantity, unitPrice: product.price, subtotal: product.price * cartItem.quantity });
    }
    const now = new Date().toISOString();
    const id = `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const order: DemoOrder = { id, reference: `#${id.slice(-7).toUpperCase()}`, customerPlayerId: account.id, customerDisplayName: account.name, customerDiscord: account.discord, items, subtotal: items.reduce((sum, item) => sum + item.subtotal, 0), discount: 0, total: items.reduce((sum, item) => sum + item.subtotal, 0), currency: 'USD', status: 'Pending', paymentStatus: 'Not Paid', createdAt: now, updatedAt: now };
    this.orders.update(orders => [order, ...orders]);
    this.saveOrders();
    this.lastOrder.set(order.reference);
    this.recordAudit({ actorName: account.name, actorRole: account.role, actionType: 'Order created', targetType: 'Order', targetId: order.id, description: `Created demo order ${order.reference}`, newValues: { total: order.total, itemCount: order.items.length }, status: 'Success' });
    this.addOrderNotification(account.id, order.id, 'Order created', 'Demo order created', `Your order ${order.reference} was saved locally.`);
    for (const staff of this.auth.accounts.filter(candidate => this.auth.canViewStaffOrders(candidate))) this.addOrderNotification(staff.id, order.id, 'Order created', 'New demo order', `${account.name} placed ${order.reference}.`);
    return order;
  }

  getVisiblePayments(account = this.auth.currentAccount()): DemoPayment[] {
    if (!account || !this.auth.canViewOwnOrders(account)) return [];
    return this.auth.canViewStaffOrders(account) ? this.payments() : this.payments().filter(payment => payment.customerPlayerId === account.id);
  }

  getPayment(id: string, account = this.auth.currentAccount()): DemoPayment | null {
    return this.getVisiblePayments(account).find(payment => payment.id === id) ?? null;
  }

  createDemoPayment(orderId: string, method: DemoPaymentMethod, outcome: DemoPaymentOutcome): DemoPayment | null {
    const account = this.auth.currentAccount();
    const order = this.orders().find(item => item.id === orderId);
    if (!account || !order || order.customerPlayerId !== account.id || !this.auth.canCreateOrders(account) || !['card-demo', 'paypal-demo'].includes(method)) return null;
    const existingSuccess = this.payments().find(payment => payment.orderId === orderId && payment.status === 'Successful (Demo)');
    if (existingSuccess) return existingSuccess;
    const now = new Date().toISOString();
    const status: DemoPaymentRecordStatus = outcome === 'success' ? 'Successful (Demo)' : outcome === 'failure' ? 'Failed (Demo)' : 'Cancelled (Demo)';
    const payment: DemoPayment = { id: `PAY-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, reference: `PAY-${Date.now().toString(36).toUpperCase()}`, orderId, customerPlayerId: account.id, method, amount: order.total, currency: order.currency, status, createdAt: now, updatedAt: now, ...(outcome === 'failure' ? { failureReason: 'Demo payment was intentionally declined.' } : outcome === 'cancelled' ? { failureReason: 'Demo payment was cancelled by the player.' } : {}) };
    this.payments.update(payments => [payment, ...payments]);
    this.savePayments();
    const orderPaymentStatus: DemoPaymentStatus = status;
    this.orders.update(orders => orders.map(item => item.id === orderId ? { ...item, paymentStatus: orderPaymentStatus, updatedAt: now } : item));
    this.saveOrders();
    this.recordAudit({ actorName: account.name, actorRole: account.role, actionType: `Demo payment ${outcome}`, targetType: 'Payment', targetId: payment.id, description: `${status} for order ${order.reference}`, previousValues: { paymentStatus: order.paymentStatus }, newValues: { paymentStatus: orderPaymentStatus, orderReference: order.reference, amount: payment.amount, currency: payment.currency }, status: 'Success' });
    const notificationType = outcome === 'success' ? 'Payment succeeded' : outcome === 'failure' ? 'Payment failed' : 'Payment cancelled';
    this.addPaymentNotification(account.id, payment.id, notificationType, `Demo payment ${outcome}`, `${payment.reference} for ${order.reference}: ${status}.`);
    if (outcome === 'success') this.clearCart();
    return payment;
  }

  updateOrderStatus(id: string, status: DemoOrderStatus): boolean {
    const account = this.auth.currentAccount();
    const order = this.orders().find(item => item.id === id);
    if (!account || !order || !this.auth.canChangeOrderStatus(account) || !['Pending', 'Processing', 'Completed', 'Cancelled'].includes(status) || order.status === status) return false;
    const previous = order.status;
    this.orders.update(items => items.map(item => item.id === id ? { ...item, status, updatedAt: new Date().toISOString() } : item));
    this.saveOrders();
    this.recordAudit({ actorName: account.name, actorRole: account.role, actionType: status === 'Cancelled' ? 'Order cancelled' : 'Order status changed', targetType: 'Order', targetId: id, description: `Changed order ${order.reference} status`, previousValues: { status: previous }, newValues: { status }, status: 'Success' });
    const type = status === 'Cancelled' ? 'Order cancelled' : status === 'Completed' ? 'Order completed' : 'Order status';
    this.addOrderNotification(order.customerPlayerId, order.id, type, `Order ${status.toLowerCase()}`, `${order.reference} is now ${status}.`);
    return true;
  }

  cancelOrder(id: string): boolean { return this.auth.canCancelOrders() ? this.updateOrderStatus(id, 'Cancelled') : false; }

  addToCart(product: DemoProduct): void {
    this.lastOrder.set(null);
    this.cart.update(items => {
      const existing = items.find(item => item.product.id === product.id);
      return existing
        ? items.map(item => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item)
        : [...items, { product, quantity: 1 }];
    });
  }

  changeQuantity(productId: string, delta: number): void {
    this.cart.update(items => items
      .map(item => item.product.id === productId ? { ...item, quantity: item.quantity + delta } : item)
      .filter(item => item.quantity > 0));
  }

  removeFromCart(productId: string): void {
    this.cart.update(items => items.filter(item => item.product.id !== productId));
  }

  clearCart(): void {
    this.cart.set([]);
  }

  savePlayers(players: DemoPlayer[]): void {
    this.players.set(players);
    if (typeof localStorage !== 'undefined') localStorage.setItem(this.playerStorageKey, JSON.stringify(players));
  }

  canManageApplications(): boolean { return this.auth.canManageApplications(); }

  canManagePlayers(): boolean { return this.auth.canManagePlayers(); }

  canManageBans(): boolean { return this.auth.canManageBans(); }

  updatePlayer(id: string, changes: Partial<Pick<DemoPlayer, 'name' | 'characterName' | 'accountStatus'>>): boolean {
    if (!this.canManagePlayers()) return false;
    const player = this.players().find(item => item.id === id);
    if (!player || player.role === 'Owner' || !this.isValidPlayerUpdate(changes)) return false;
    const previousValues: Record<string, unknown> = {};
    const newValues: Record<string, unknown> = {};
    for (const key of ['name', 'characterName', 'accountStatus'] as const) {
      if (changes[key] !== undefined && changes[key] !== player[key]) {
        previousValues[key] = player[key];
        newValues[key] = changes[key];
      }
    }
    if (!Object.keys(newValues).length) return false;
    this.players.update(items => items.map(item => item.id === id ? { ...item, ...changes, name: changes.name?.trim() ?? item.name, characterName: changes.characterName?.trim() ?? item.characterName } : item));
    this.savePlayers(this.players());
    const actor = this.auth.currentAccount();
    this.recordAudit({ actorName: actor?.name ?? 'Unknown actor', actorRole: actor?.role ?? 'Unknown', actionType: 'Player information updated', targetType: 'Player', targetId: id, description: `Updated player information for ${player.name}`, previousValues, newValues, status: 'Success' });
    return true;
  }

  private isValidPlayerUpdate(changes: Partial<Pick<DemoPlayer, 'name' | 'characterName' | 'accountStatus'>>): boolean {
    const allowed = ['name', 'characterName', 'accountStatus'];
    if (Object.keys(changes).some(key => !allowed.includes(key))) return false;
    if (changes.name !== undefined && changes.name.trim().length < 2) return false;
    if (changes.characterName !== undefined && changes.characterName.trim().length > 80) return false;
    return changes.accountStatus === undefined || ['Active', 'Pending', 'Suspended', 'Inactive'].includes(changes.accountStatus);
  }

  canManageRolePermissions(): boolean { return this.auth.canManageRolePermissions(); }

  updateRolePermissions(role: DemoRole, permissions: Partial<Record<PermissionModule, PermissionAction[]>>): boolean {
    if (!this.canManageRolePermissions() || role === 'Owner') return false;
    const previousValues = this.auth.getRolePermissions(role);
    if (!this.auth.updateRolePermissions(role, permissions)) return false;
    this.recordAudit({ actorName: this.auth.currentAccount()?.name ?? 'Unknown actor', actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: 'Role permissions updated', targetType: 'Role', targetId: role, description: `Updated permissions for the ${role} role`, previousValues, newValues: permissions, status: 'Success' });
    return true;
  }

  recordAudit(event: Omit<DemoAuditEvent, 'id' | 'timestamp'>): DemoAuditEvent {
    const record: DemoAuditEvent = { ...event, id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, timestamp: new Date().toISOString() };
    this.auditEvents.update(events => [record, ...events]);
    if (typeof localStorage !== 'undefined') localStorage.setItem(this.auditStorageKey, JSON.stringify(this.auditEvents()));
    return record;
  }

  getVisibleAuditEvents(): DemoAuditEvent[] {
    return this.auditEvents().filter(event => this.auth.canViewAuditTarget(event.targetType));
  }

  getVisibleTickets(): DemoTicket[] {
    const account = this.auth.currentAccount();
    if (!account || !this.auth.token() || !this.auth.canViewOwnTickets(account)) return [];
    return this.auth.canViewStaffTickets(account) ? this.tickets() : this.tickets().filter(ticket => ticket.creatorPlayerId === account.id);
  }

  getTicket(id: string): DemoTicket | null { return this.getVisibleTickets().find(ticket => ticket.id === id) ?? null; }

  createTicket(input: Pick<DemoTicket, 'subject' | 'description' | 'category' | 'priority'>): DemoTicket | null {
    const account = this.auth.currentAccount();
    if (!account || !this.auth.canCreateOwnTickets(account) || !this.isValidTicketInput(input)) return null;
    const duplicate = this.tickets().find(ticket => ticket.creatorPlayerId === account.id && ticket.subject === input.subject.trim() && ticket.description === input.description.trim() && Date.now() - Date.parse(ticket.createdAt) < 5000);
    if (duplicate) return duplicate;
    const now = new Date().toISOString();
    const ticketId = this.uniqueId('TKT');
    const ticket: DemoTicket = { id: ticketId, reference: `#${ticketId.slice(-6)}`, subject: input.subject.trim(), description: input.description.trim(), category: input.category, priority: input.priority, status: 'Open', creatorPlayerId: account.id, creatorDisplayName: account.name, createdAt: now, updatedAt: now, messages: [{ id: this.uniqueId('MSG'), senderId: account.id, senderName: account.name, senderRole: account.role, senderType: 'Player', body: input.description.trim(), createdAt: now }] };
    this.tickets.update(items => [ticket, ...items]);
    this.saveTickets();
    for (const staff of this.auth.accounts.filter(candidate => this.auth.canViewStaffTickets(candidate))) this.addNotification({ recipientAccountId: staff.id, ticketId: ticket.id, category: 'Support Tickets', type: 'Ticket created', title: 'New support ticket', message: `${account.name} opened ${ticket.reference}.`, sourceId: ticket.id });
    this.recordAudit({ actorName: account.name, actorRole: account.role, actionType: 'Ticket created', targetType: 'Ticket', targetId: ticket.id, description: `Created support ticket ${ticket.reference} (${ticket.category})`, newValues: { category: ticket.category, priority: ticket.priority }, status: 'Success' });
    return ticket;
  }

  addTicketMessage(ticketId: string, body: string): boolean {
    const account = this.auth.currentAccount();
    const ticket = this.getTicket(ticketId);
    const messageBody = body.trim();
    if (!account || !ticket || !messageBody || messageBody.length > 4000 || ticket.status === 'Closed') return false;
    const isOwner = ticket.creatorPlayerId === account.id;
    const allowed = isOwner ? this.auth.canReplyToOwnTickets(account) : this.auth.canReplyToStaffTickets(account);
    if (!allowed) return false;
    const now = new Date().toISOString();
    const message: DemoTicketMessage = { id: this.uniqueId('MSG'), senderId: account.id, senderName: account.name, senderRole: account.role, senderType: isOwner ? 'Player' : 'Staff', body: messageBody, createdAt: now };
    this.tickets.update(items => items.map(item => item.id === ticketId ? { ...item, updatedAt: now, status: isOwner ? 'Waiting for Staff' : 'Waiting for Player', messages: [...item.messages, message] } : item));
    this.saveTickets();
    if (message.senderType === 'Staff') {
      this.recordAudit({ actorName: account.name, actorRole: account.role, actionType: 'Ticket reply added', targetType: 'Ticket', targetId: ticket.id, description: `Added a staff reply to ${ticket.reference}`, status: 'Success' });
      this.addNotification({ recipientAccountId: ticket.creatorPlayerId, ticketId, category: 'Support Tickets', type: 'Ticket reply', title: 'Ticket reply received', message: `Staff replied to ${ticket.reference}.`, sourceId: message.id });
    } else {
      for (const staff of this.auth.accounts.filter(candidate => this.auth.canViewStaffTickets(candidate))) this.addNotification({ recipientAccountId: staff.id, ticketId, category: 'Support Tickets', type: 'Ticket reply', title: 'Ticket reply received', message: `${account.name} replied to ${ticket.reference}.`, sourceId: message.id });
    }
    return true;
  }

  updateTicketStatus(ticketId: string, status: DemoTicketStatus): boolean {
    const account = this.auth.currentAccount();
    const ticket = this.getTicket(ticketId);
    if (!account || !ticket || !this.auth.canChangeTicketStatus(account) || !['Open', 'In Progress', 'Waiting for Player', 'Waiting for Staff', 'Closed'].includes(status) || ticket.status === status) return false;
    const now = new Date().toISOString();
    this.tickets.update(items => items.map(item => item.id === ticketId ? { ...item, status, updatedAt: now, closedAt: status === 'Closed' ? now : undefined } : item));
    this.saveTickets();
    this.recordAudit({ actorName: account.name, actorRole: account.role, actionType: status === 'Closed' ? 'Ticket closed' : 'Ticket status changed', targetType: 'Ticket', targetId: ticket.id, description: `${status === 'Closed' ? 'Closed' : 'Changed status of'} ${ticket.reference}`, previousValues: { status: ticket.status }, newValues: { status }, status: 'Success' });
    this.addNotification({ recipientAccountId: ticket.creatorPlayerId, ticketId, category: 'Support Tickets', type: 'Ticket status', title: 'Ticket status changed', message: `${ticket.reference} is now ${status}.`, sourceId: `${ticket.id}:${now}` });
    return true;
  }

  assignTicket(ticketId: string, staffId: string): boolean {
    const account = this.auth.currentAccount();
    const ticket = this.getTicket(ticketId);
    const staff = this.auth.accounts.find(candidate => candidate.id === staffId && ['Owner', 'Admin', 'Supervisor', 'Moderator'].includes(candidate.role));
    if (!account || !ticket || !staff || !this.auth.canAssignTickets(account)) return false;
    this.tickets.update(items => items.map(item => item.id === ticketId ? { ...item, assignedStaffId: staff.id, assignedStaffName: staff.name, updatedAt: new Date().toISOString() } : item));
    this.saveTickets();
    this.recordAudit({ actorName: account.name, actorRole: account.role, actionType: ticket.assignedStaffId ? 'Ticket reassigned' : 'Ticket assigned', targetType: 'Ticket', targetId: ticket.id, description: `Assigned ${ticket.reference} to ${staff.name}`, previousValues: { assignedStaffId: ticket.assignedStaffId ?? null }, newValues: { assignedStaffId: staff.id }, status: 'Success' });
    this.addNotification({ recipientAccountId: staff.id, ticketId, category: 'Support Tickets', type: 'Ticket assignment', title: 'Ticket assigned', message: `${ticket.reference} was assigned to you.`, sourceId: `${ticket.id}:${staff.id}` });
    return true;
  }

  closeTicket(ticketId: string): boolean {
    const account = this.auth.currentAccount();
    const ticket = this.getTicket(ticketId);
    if (!account || !ticket || ticket.status === 'Closed') return false;
    const isOwner = ticket.creatorPlayerId === account.id;
    if (!(isOwner ? this.auth.canCloseTickets(account) : this.auth.canChangeTicketStatus(account))) return false;
    return isOwner ? this.closeOwnTicket(ticket) : this.updateTicketStatus(ticketId, 'Closed');
  }

  getVisibleNotifications(): DemoNotification[] {
    const account = this.auth.currentAccount();
    return account ? this.notifications().filter(notification => notification.recipientAccountId === account.id).sort((left, right) => right.createdAt.localeCompare(left.createdAt)) : [];
  }

  markNotificationRead(id: string): boolean {
    const account = this.auth.currentAccount();
    if (!account || !this.notifications().some(item => item.id === id && item.recipientAccountId === account.id)) return false;
    this.notifications.update(items => items.map(item => item.id === id ? { ...item, read: true } : item));
    this.saveNotifications();
    return true;
  }

  markAllNotificationsRead(): number {
    const account = this.auth.currentAccount();
    if (!account) return 0;
    let changed = 0;
    this.notifications.update(items => items.map(item => {
      if (item.recipientAccountId !== account.id || item.read) return item;
      changed += 1;
      return { ...item, read: true };
    }));
    if (changed) this.saveNotifications();
    return changed;
  }

  deleteNotification(id: string): boolean {
    const account = this.auth.currentAccount();
    if (!account || !this.notifications().some(item => item.id === id && item.recipientAccountId === account.id)) return false;
    this.notifications.update(items => items.filter(item => item.id !== id));
    this.saveNotifications();
    return true;
  }

  clearNotifications(): number {
    const account = this.auth.currentAccount();
    if (!account) return 0;
    const count = this.notifications().filter(item => item.recipientAccountId === account.id).length;
    if (count) {
      this.notifications.update(items => items.filter(item => item.recipientAccountId !== account.id));
      this.saveNotifications();
    }
    return count;
  }

  createNotification(input: { category: DemoNotificationCategory; type: DemoNotification['type']; title: string; message: string; sourceId: string }): boolean {
    const account = this.auth.currentAccount();
    if (!account) return false;
    this.addNotification({ ...input, recipientAccountId: account.id });
    return true;
  }

  private closeOwnTicket(ticket: DemoTicket): boolean {
    const now = new Date().toISOString();
    this.tickets.update(items => items.map(item => item.id === ticket.id ? { ...item, status: 'Closed', closedAt: now, updatedAt: now } : item));
    this.saveTickets();
    return true;
  }

  private isValidTicketInput(input: Pick<DemoTicket, 'subject' | 'description' | 'category' | 'priority'>): boolean {
    return typeof input.subject === 'string' && input.subject.trim().length >= 3 && input.subject.trim().length <= 120 && typeof input.description === 'string' && input.description.trim().length >= 20 && input.description.trim().length <= 4000 && ['General Support', 'Player Report', 'Bug Report', 'Ban Appeal', 'Technical Support', 'Other'].includes(input.category) && ['Low', 'Normal', 'High', 'Urgent'].includes(input.priority);
  }

  private uniqueId(prefix: string): string { return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }

  private addNotification(input: Omit<DemoNotification, 'id' | 'createdAt' | 'read'> & { sourceId: string }): void {
    if (!this.shouldNotify(input.recipientAccountId, input.category ?? this.inferNotificationCategory(input.type))) return;
    const id = `${input.ticketId ?? input.orderId ?? input.paymentId ?? 'system'}:${input.recipientAccountId}:${input.type}:${input.sourceId}`;
    if (this.notifications().some(item => item.id === id)) return;
    this.notifications.update(items => [{ ...input, category: input.category ?? this.inferNotificationCategory(input.type), id, createdAt: new Date().toISOString(), read: false }, ...items]);
    this.saveNotifications();
  }

  private shouldNotify(accountId: string, category: DemoNotificationCategory): boolean {
    if (category === 'Account' || category === 'Security') return true;
    const preferences = this.userPreferences()[accountId] ?? this.defaultUserPreferences();
    const settings = preferences.notifications;
    if (category === 'Support Tickets') return settings.ticketUpdates || settings.ticketReplies;
    if (category === 'Shop and Orders') return settings.orderUpdates;
    if (category === 'Payments') return settings.paymentUpdates;
    if (category === 'Server Status') return settings.discordDemoNotifications;
    return settings.accountNotifications;
  }

  private inferNotificationCategory(type: DemoNotification['type']): DemoNotificationCategory {
    if (type.startsWith('Ticket')) return 'Support Tickets';
    if (type.startsWith('Order')) return 'Shop and Orders';
    if (type.startsWith('Payment')) return 'Payments';
    if (type === 'Whitelist status') return 'Whitelist';
    if (type === 'Ban status') return 'Bans';
    return 'System';
  }

  private saveTickets(): void { if (typeof localStorage !== 'undefined') localStorage.setItem(this.ticketStorageKey, JSON.stringify(this.tickets())); }
  private saveOrders(): void { if (typeof localStorage !== 'undefined') localStorage.setItem(this.orderStorageKey, JSON.stringify(this.orders())); }
  private savePayments(): void { if (typeof localStorage !== 'undefined') localStorage.setItem(this.paymentStorageKey, JSON.stringify(this.payments())); }
  private saveNotifications(): void { if (typeof localStorage !== 'undefined') localStorage.setItem(this.notificationStorageKey, JSON.stringify(this.notifications())); }

  private restoreTickets(): DemoTicket[] { return this.restoreList(this.ticketStorageKey, []); }
  private restoreOrders(): DemoOrder[] { return this.restoreList(this.orderStorageKey, []); }
  private restorePayments(): DemoPayment[] { return this.restoreList(this.paymentStorageKey, []); }
  private restoreUserPreferences(): Record<string, DemoUserPreferences> {
    if (typeof localStorage === 'undefined') return {};
    try {
      const parsed = JSON.parse(localStorage.getItem(this.userPreferencesStorageKey) ?? '{}') as Record<string, Partial<DemoUserPreferences>>;
      return Object.fromEntries(Object.entries(parsed).map(([id, value]) => [id, { ...this.defaultUserPreferences(), ...value, notifications: { ...this.defaultUserPreferences().notifications, ...(value.notifications ?? {}) } }]));
    } catch { return {}; }
  }
  private defaultUserPreferences(): DemoUserPreferences { return { theme: 'dark', density: 'comfortable', language: 'en', notifications: { ticketUpdates: true, ticketReplies: true, orderUpdates: true, paymentUpdates: true, accountNotifications: true, discordDemoNotifications: true } }; }
  private saveUserPreferences(): void { if (typeof localStorage !== 'undefined') localStorage.setItem(this.userPreferencesStorageKey, JSON.stringify(this.userPreferences())); }
  private restoreNotifications(): DemoNotification[] {
    const records = this.restoreList<DemoNotification>(this.notificationStorageKey, []);
    return records.filter(item => !!item && typeof item.id === 'string' && typeof item.recipientAccountId === 'string' && typeof item.title === 'string' && typeof item.message === 'string').map(item => ({ ...item, category: item.category ?? this.inferNotificationCategory(item.type) }));
  }

  private addOrderNotification(recipientAccountId: string, orderId: string, type: 'Order created' | 'Order status' | 'Order completed' | 'Order cancelled', title: string, message: string): void {
    this.addNotification({ recipientAccountId, orderId, category: 'Shop and Orders', type, title, message, sourceId: `${orderId}:${type}` });
  }

  private addPaymentNotification(recipientAccountId: string, paymentId: string, type: 'Payment succeeded' | 'Payment failed' | 'Payment cancelled', title: string, message: string): void {
    this.addNotification({ recipientAccountId, paymentId, category: 'Payments', type, title, message, sourceId: `${paymentId}:${type}` });
  }

  reviewUnbanRequest(id: string, decision: 'Approved' | 'Rejected', notes: string): boolean {
    if (!this.canManageBans() || (decision === 'Rejected' && !notes.trim())) return false;
    const request = this.unbanRequests().find(item => item.id === id);
    if (!request || request.status !== 'Pending') return false;
    const ban = this.bans().find(item => item.id === request.banId);
    if (!ban) return false;
    const reviewer = this.auth.currentAccount()?.name ?? 'Unknown reviewer';
    const reviewDate = this.today();
    this.unbanRequests.update(items => items.map(item => item.id === id ? { ...item, status: decision, reviewer, reviewDate, decisionNotes: notes.trim() } : item));
    if (decision === 'Approved') {
      this.bans.update(items => items.map(item => item.id === ban.id ? { ...item, status: 'Lifted' } : item));
      this.players.update(items => items.map(player => player.id === ban.playerId ? { ...player, accountStatus: 'Active', moderationHistory: [`Unban approved by ${reviewer} · ${reviewDate}`, ...player.moderationHistory] } : player));
      this.savePlayers(this.players());
    }
    this.banHistory.update(items => [{ id: `BAN-H-${Date.now()}`, banId: ban.id, action: decision === 'Approved' ? 'Unban approved' : 'Unban rejected', actor: reviewer, date: reviewDate, notes: notes.trim() }, ...items]);
    this.saveBanData();
    this.recordAudit({ actorName: reviewer, actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: `Unban ${decision.toLowerCase()}`, targetType: 'UnbanRequest', targetId: id, description: `${decision} unban request for ${request.applicant}`, previousValues: { status: 'Pending' }, newValues: { status: decision, notes: notes.trim() }, status: 'Success' });
    this.addNotification({ recipientAccountId: request.playerId, category: 'Bans', type: 'Ban status', title: `Unban request ${decision.toLowerCase()}`, message: `Your unban request was ${decision.toLowerCase()}.`, sourceId: request.id });
    return true;
  }

  private today(): string { return new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); }

  private saveBanData(): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(this.banStorageKey, JSON.stringify(this.bans()));
    localStorage.setItem(this.unbanStorageKey, JSON.stringify(this.unbanRequests()));
    localStorage.setItem(this.banHistoryStorageKey, JSON.stringify(this.banHistory()));
  }

  private restoreBans(): DemoBan[] {
    const fallback: DemoBan[] = [
      { id: 'BAN-0081', playerId: 'citizen-02', playerName: 'Chris Walker', discord: 'cwalker#2088', reason: 'Fail RP during a public scene', type: 'Temporary', startDate: '22 Nov 2026', expiryDate: '22 Dec 2026', staffMember: 'Jordan Blake', status: 'Active' },
      { id: 'BAN-0080', playerId: 'applicant-02', playerName: 'Jamie Parker', discord: 'jparker#7720', reason: 'Repeated community rule violations', type: 'Permanent', startDate: '18 Nov 2026', expiryDate: 'Permanent', staffMember: 'Alex Morgan', status: 'Active' }
    ];
    return this.restoreList(this.banStorageKey, fallback);
  }

  private restoreUnbanRequests(): DemoUnbanRequest[] {
    const fallback: DemoUnbanRequest[] = [
      { id: 'UNBAN-101', banId: 'BAN-0081', playerId: 'citizen-02', applicant: 'Chris Walker', reason: 'I understand the rule and would like to return after the incident.', submissionDate: '25 Nov 2026', status: 'Pending', reviewer: '—', reviewDate: '—', decisionNotes: '' },
      { id: 'UNBAN-102', banId: 'BAN-0080', playerId: 'applicant-02', applicant: 'Jamie Parker', reason: 'I would like to appeal the permanent ban.', submissionDate: '26 Nov 2026', status: 'Pending', reviewer: '—', reviewDate: '—', decisionNotes: '' },
      { id: 'UNBAN-100', banId: 'BAN-0080', playerId: 'applicant-02', applicant: 'Jamie Parker', reason: 'I would like to appeal and provide more context.', submissionDate: '20 Nov 2026', status: 'Rejected', reviewer: 'Alex Morgan', reviewDate: '21 Nov 2026', decisionNotes: 'Permanent ban remains in place for now.' }
    ];
    return this.restoreList(this.unbanStorageKey, fallback);
  }

  private restoreBanHistory(): DemoBanHistoryRecord[] {
    const fallback: DemoBanHistoryRecord[] = [
      { id: 'BAN-H-001', banId: 'BAN-0081', action: 'Ban issued', actor: 'Jordan Blake', date: '22 Nov 2026', notes: 'Temporary ban issued after staff review.' },
      { id: 'BAN-H-002', banId: 'BAN-0080', action: 'Ban issued', actor: 'Alex Morgan', date: '18 Nov 2026', notes: 'Permanent ban issued after repeated violations.' }
    ];
    return this.restoreList(this.banHistoryStorageKey, fallback);
  }

  private restoreList<T>(key: string, fallback: T[]): T[] {
    if (typeof localStorage === 'undefined') return fallback;
    const stored = localStorage.getItem(key);
    if (!stored) return fallback;
    try {
      const parsed = JSON.parse(stored) as T[];
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  reviewApplication(id: string, decision: 'Approved' | 'Rejected', notes: string): boolean {
    if (!this.canManageApplications() || (decision === 'Rejected' && !notes.trim())) return false;
    const application = this.applications().find(item => item.id === id);
    if (!application) return false;
    const reviewer = this.auth.currentAccount()?.name ?? 'Unknown reviewer';
    const reviewDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    this.applications.update(items => items.map(item => item.id === id ? {
      ...item,
      status: decision,
      reviewer,
      reviewDate,
      decision,
      notes: notes.trim()
    } : item));
    this.saveApplications();
    this.players.update(players => players.map(player => player.id === application.playerId ? {
      ...player,
      whitelistStatus: decision === 'Approved' ? 'Whitelisted' : 'Not whitelisted',
      whitelistHistory: [
        `${decision} by ${reviewer} · ${reviewDate}`,
        ...player.whitelistHistory
      ]
    } : player));
    this.savePlayers(this.players());
    this.auth.updateLocalWhitelist(application.playerId, decision === 'Approved');
    this.recordAudit({ actorName: reviewer, actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: `Whitelist ${decision.toLowerCase()}`, targetType: 'Application', targetId: id, description: `${decision} whitelist application for ${application.applicantName}`, previousValues: { status: application.status, whitelistStatus: 'Not whitelisted' }, newValues: { status: decision, whitelistStatus: decision === 'Approved' ? 'Whitelisted' : 'Not whitelisted', notes: notes.trim() }, status: 'Success' });
    this.addNotification({ recipientAccountId: application.playerId, category: 'Whitelist', type: 'Whitelist status', title: `Whitelist application ${decision.toLowerCase()}`, message: `Your whitelist application was ${decision.toLowerCase()}.`, sourceId: application.id });
    return true;
  }

  private saveApplications(): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem(this.applicationStorageKey, JSON.stringify(this.applications()));
  }

  private restoreApplications(): DemoApplication[] {
    const fallback: DemoApplication[] = [
      { id: 'APP-2031', playerId: 'applicant-01', applicantName: 'Morgan Hayes', discord: 'mhayes#1204', applicationDate: '29 Nov 2026', status: 'Pending', reviewer: '—', reviewDate: '—', decision: 'Awaiting review', notes: '', answers: { characterName: 'Morgan Hayes', age: '24', experience: 'Two years of serious roleplay across community servers.', scenario: 'I would de-escalate the situation and keep the scene respectful and in character.', agreement: 'Agreed to the NIGHTMARE RP rules.' } },
      { id: 'APP-2030', playerId: 'citizen-01', applicantName: 'Sam Carter', discord: 'samc#8812', applicationDate: '23 Nov 2026', status: 'Approved', reviewer: 'Jordan Blake', reviewDate: '24 Nov 2026', decision: 'Approved', notes: 'Strong scenario answers.', answers: { characterName: 'Sam Carter', age: '28', experience: 'Experienced roleplayer focused on character-driven stories.', scenario: 'I would prioritize safety and communicate clearly with the other players.', agreement: 'Agreed to the NIGHTMARE RP rules.' } },
      { id: 'APP-2029', playerId: 'applicant-02', applicantName: 'Jamie Parker', discord: 'jparker#7720', applicationDate: '21 Nov 2026', status: 'Rejected', reviewer: 'Alex Morgan', reviewDate: '22 Nov 2026', decision: 'Rejected', notes: 'Please provide more detail in the scenario response.', answers: { characterName: 'Jamie Parker', age: '21', experience: 'New to serious roleplay.', scenario: 'I would ask staff what to do.', agreement: 'Agreed to the NIGHTMARE RP rules.' } }
    ];
    if (typeof localStorage === 'undefined') return fallback;
    const stored = localStorage.getItem(this.applicationStorageKey);
    if (!stored) return fallback;
    try {
      const parsed = JSON.parse(stored) as DemoApplication[];
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  private restorePlayers(): DemoPlayer[] {
    const fallback: DemoPlayer[] = this.auth.accounts.map((account, index) => ({
      id: account.id,
      name: account.name,
      discord: account.discord,
      citizenId: account.citizenId,
      registeredAt: `${12 - Math.min(index, 8)} Oct 2026`,
      whitelistStatus: account.whitelist ? 'Whitelisted' : 'Not whitelisted',
      accountStatus: account.role === 'Citizen' ? 'Pending' : 'Active',
      role: account.role,
      lastActivity: index < 5 ? `${24 - index} Nov 2026 18:${42 - index}` : 'No recent activity',
      whitelistHistory: account.whitelist ? ['Approved · 20 Oct 2026', 'Application submitted · 18 Oct 2026'] : ['Application submitted · 29 Nov 2026'],
      moderationHistory: account.role === 'Citizen' ? [] : ['No moderation records']
    }));

    if (typeof localStorage === 'undefined') return fallback;
    const stored = localStorage.getItem(this.playerStorageKey);
    if (!stored) return fallback;
    try {
      const parsed = JSON.parse(stored) as DemoPlayer[];
      return Array.isArray(parsed) && parsed.length ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  canManageNews(): boolean { return this.auth.canManageNews(); }
  canManageAnnouncements(): boolean { return this.auth.canManageNews(); }
  canManageShop(): boolean { return this.auth.canManageShop(); }

  createNewsArticle(article: Omit<DemoNewsArticle, 'id'>): boolean {
    if (!this.canManageNews()) return false;
    this.newsArticles.update(items => [{ ...article, id: `ANN-${items.length + 22}` }, ...items]);
    this.saveNewsArticles();
    this.recordAudit({ actorName: this.auth.currentAccount()?.name ?? 'Unknown actor', actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: 'News article created', targetType: 'NewsArticle', targetId: this.newsArticles()[0].id, description: `Created news article “${article.title}”`, newValues: article, status: 'Success' });
    return true;
  }

  updateNewsArticle(id: string, changes: Partial<Omit<DemoNewsArticle, 'id'>>): boolean {
    if (!this.canManageNews()) return false;
    this.newsArticles.update(items => items.map(item => item.id === id ? { ...item, ...changes } : item));
    this.saveNewsArticles();
    const updated = this.newsArticles().find(item => item.id === id);
    if (updated) this.recordAudit({ actorName: this.auth.currentAccount()?.name ?? 'Unknown actor', actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: changes.status ? 'News article published' : 'News article edited', targetType: 'NewsArticle', targetId: id, description: `${changes.status ? 'Published' : 'Edited'} news article “${updated.title}”`, newValues: changes, status: 'Success' });
    return true;
  }

  deleteNewsArticle(id: string): boolean {
    if (!this.canManageNews()) return false;
    const removed = this.newsArticles().find(item => item.id === id);
    this.newsArticles.update(items => items.filter(item => item.id !== id));
    this.saveNewsArticles();
    if (removed) this.recordAudit({ actorName: this.auth.currentAccount()?.name ?? 'Unknown actor', actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: 'News article deleted', targetType: 'NewsArticle', targetId: id, description: `Deleted news article “${removed.title}”`, previousValues: removed, status: 'Success' });
    return true;
  }

  publishNewsArticle(id: string, status: DemoNewsArticle['status']): boolean {
    return this.updateNewsArticle(id, { status });
  }

  getPublishedNews(): DemoNewsArticle[] {
    return this.newsArticles().filter(article => article.status === 'Published');
  }

  createAnnouncement(announcement: Omit<DemoAnnouncement, 'id'>): boolean {
    if (!this.canManageAnnouncements()) return false;
    this.announcements.update(items => [{ ...announcement, id: `NOTICE-${Date.now()}` }, ...items]);
    this.saveAnnouncements();
    this.recordAudit({ actorName: this.auth.currentAccount()?.name ?? 'Unknown actor', actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: 'Announcement created', targetType: 'Announcement', targetId: this.announcements()[0].id, description: `Created announcement “${announcement.title}”`, newValues: announcement, status: 'Success' });
    return true;
  }

  updateAnnouncement(id: string, changes: Partial<Omit<DemoAnnouncement, 'id'>>): boolean {
    if (!this.canManageAnnouncements()) return false;
    this.announcements.update(items => items.map(item => item.id === id ? { ...item, ...changes } : item));
    this.saveAnnouncements();
    const updated = this.announcements().find(item => item.id === id);
    if (updated) this.recordAudit({ actorName: this.auth.currentAccount()?.name ?? 'Unknown actor', actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: changes.active === true ? 'Announcement activated' : changes.active === false ? 'Announcement deactivated' : 'Announcement edited', targetType: 'Announcement', targetId: id, description: `Updated announcement “${updated.title}”`, newValues: changes, status: 'Success' });
    return true;
  }

  deleteAnnouncement(id: string): boolean {
    if (!this.canManageAnnouncements()) return false;
    const removed = this.announcements().find(item => item.id === id);
    this.announcements.update(items => items.filter(item => item.id !== id));
    this.saveAnnouncements();
    if (removed) this.recordAudit({ actorName: this.auth.currentAccount()?.name ?? 'Unknown actor', actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: 'Announcement deleted', targetType: 'Announcement', targetId: id, description: `Deleted announcement “${removed.title}”`, previousValues: removed, status: 'Success' });
    return true;
  }

  isAnnouncementActive(announcement: DemoAnnouncement, now = new Date()): boolean {
    if (!announcement.active) return false;
    const start = announcement.startDate ? new Date(`${announcement.startDate}T00:00:00`) : null;
    const end = announcement.endDate ? new Date(`${announcement.endDate}T23:59:59`) : null;
    return (!start || now >= start) && (!end || now <= end);
  }

  getActiveAnnouncements(now = new Date()): DemoAnnouncement[] {
    const dismissed = this.getDismissedAnnouncements();
    return this.announcements().filter(item => item.showOnHome && this.isAnnouncementActive(item, now) && !dismissed.includes(item.id));
  }

  dismissAnnouncement(id: string): void {
    if (typeof localStorage === 'undefined') return;
    const dismissed = this.getDismissedAnnouncements();
    if (!dismissed.includes(id)) localStorage.setItem(this.dismissedAnnouncementStorageKey, JSON.stringify([...dismissed, id]));
  }

  private getDismissedAnnouncements(): string[] {
    if (typeof localStorage === 'undefined') return [];
    try { return JSON.parse(localStorage.getItem(this.dismissedAnnouncementStorageKey) ?? '[]') as string[]; } catch { return []; }
  }

  private saveNewsArticles(): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem(this.newsStorageKey, JSON.stringify(this.newsArticles()));
  }

  private saveAnnouncements(): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem(this.announcementStorageKey, JSON.stringify(this.announcements()));
  }

  private restoreNewsArticles(): DemoNewsArticle[] {
    const fallback: DemoNewsArticle[] = [
      { id: 'ANN-021', slug: 'update-1', title: 'City community meeting', summary: 'A sample announcement for the next community meeting and staff Q&A.', content: 'Join the community meeting for updates, questions and a preview of what comes next in NIGHTMARE RP.', category: 'Event', coverImage: '', author: 'Nightmare Owner', publicationDate: '2026-11-24', status: 'Published', date: '24 Nov 2026', description: 'A sample announcement for the next community meeting and staff Q&A.' },
      { id: 'ANN-020', slug: 'update-2', title: 'Whitelist applications', summary: 'A preview post explaining the application process for new citizens.', content: 'Whitelist applications are open in the local demo preview.', category: 'Announcement', coverImage: '', author: 'Alex Morgan', publicationDate: '2026-11-20', status: 'Published', date: '20 Nov 2026', description: 'A preview post explaining the application process for new citizens.' },
      { id: 'ANN-019', slug: 'update-3', title: 'NIGHTMARE city update', summary: 'A sample development update with planned improvements and community feedback.', content: 'This update covers planned improvements and community feedback.', category: 'Update', coverImage: '', author: 'Jordan Blake', publicationDate: '2026-11-15', status: 'Draft', date: '15 Nov 2026', description: 'A sample development update with planned improvements and community feedback.' }
    ];
    return this.restoreList(this.newsStorageKey, fallback);
  }

  private restoreAnnouncements(): DemoAnnouncement[] {
    const fallback: DemoAnnouncement[] = [
      { id: 'NOTICE-001', title: 'Welcome to NIGHTMARE RP', message: 'Whitelist applications are currently open for new citizens.', active: true, startDate: '', endDate: '', showOnHome: true, dismissible: true },
      { id: 'NOTICE-002', title: 'Community meeting', message: 'Join the next community meeting on 24 November.', active: false, startDate: '2026-11-24', endDate: '2026-11-25', showOnHome: true, dismissible: true }
    ];
    return this.restoreList(this.announcementStorageKey, fallback);
  }

  private restoreAuditEvents(): DemoAuditEvent[] {
    return this.restoreList(this.auditStorageKey, []);
  }

  createProduct(product: DemoProduct): boolean {
    if (!this.canManageShop()) return false;
    this.productState.update(items => [...items, product]);
    this.recordAudit({ actorName: this.auth.currentAccount()?.name ?? 'Unknown actor', actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: 'Product created', targetType: 'Product', targetId: product.id, description: `Created product “${product.name}”`, newValues: product, status: 'Success' });
    return true;
  }

  updateProduct(id: string, changes: Partial<Omit<DemoProduct, 'id'>>): boolean {
    if (!this.canManageShop()) return false;
    const previous = this.products.find(item => item.id === id);
    this.productState.update(items => items.map(item => item.id === id ? { ...item, ...changes } : item));
    if (previous) this.recordAudit({ actorName: this.auth.currentAccount()?.name ?? 'Unknown actor', actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: 'Product edited', targetType: 'Product', targetId: id, description: `Edited product “${previous.name}”`, previousValues: previous, newValues: changes, status: 'Success' });
    return true;
  }

  deleteProduct(id: string): boolean {
    if (!this.canManageShop()) return false;
    const removed = this.products.find(item => item.id === id);
    this.productState.update(items => items.filter(item => item.id !== id));
    if (removed) this.recordAudit({ actorName: this.auth.currentAccount()?.name ?? 'Unknown actor', actorRole: this.auth.currentAccount()?.role ?? 'Unknown', actionType: 'Product deleted', targetType: 'Product', targetId: id, description: `Deleted product “${removed.name}”`, previousValues: removed, status: 'Success' });
    return true;
  }
}
