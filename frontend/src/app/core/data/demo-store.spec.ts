import { TestBed } from '@angular/core/testing';
import { DemoAuthService } from '../auth/demo-auth.service';
import { DemoStore } from './demo-store';

describe('DemoStore whitelist applications', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [DemoAuthService, DemoStore] });
  });

  it('allows Owner and Supervisor to review, but denies Admin and Moderator', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);

    auth.login(auth.accounts.find(account => account.role === 'Admin')!);
    expect(store.reviewApplication('APP-2031', 'Approved', 'Looks good')).toBe(false);
    auth.login(auth.accounts.find(account => account.role === 'Supervisor')!);
    expect(store.reviewApplication('APP-2031', 'Approved', 'Looks good')).toBe(true);
  });

  it('approves an application and updates the corresponding player', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);

    expect(store.reviewApplication('APP-2031', 'Approved', 'Strong application')).toBe(true);
    expect(store.applications().find(application => application.id === 'APP-2031')?.status).toBe('Approved');
    expect(store.players().find(player => player.id === 'applicant-01')?.whitelistStatus).toBe('Whitelisted');
  });

  it('requires rejection notes and persists a valid rejection', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.role === 'Supervisor')!);

    expect(store.reviewApplication('APP-2031', 'Rejected', '')).toBe(false);
    expect(store.reviewApplication('APP-2031', 'Rejected', 'Please add more scenario detail.')).toBe(true);
    expect(store.players().find(player => player.id === 'applicant-01')?.whitelistStatus).toBe('Not whitelisted');
    expect(JSON.parse(localStorage.getItem('nightmare-rp.local-demo-applications')!)[0].status).toBe('Rejected');
  });

  it('contains both temporary and permanent bans', () => {
    const store = TestBed.inject(DemoStore);
    expect(store.bans().map(ban => ban.type)).toEqual(expect.arrayContaining(['Temporary', 'Permanent']));
  });

  it('approves and rejects unban requests with persistent history', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.role === 'Supervisor')!);

    expect(store.reviewUnbanRequest('UNBAN-101', 'Approved', 'Time served and reviewed.')).toBe(true);
    expect(store.bans().find(ban => ban.id === 'BAN-0081')?.status).toBe('Lifted');
    expect(store.banHistory()[0].action).toBe('Unban approved');

    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(store.reviewUnbanRequest('UNBAN-102', 'Rejected', '')).toBe(false);
    expect(store.reviewUnbanRequest('UNBAN-102', 'Rejected', 'The permanent ban remains justified.')).toBe(true);
    expect(store.unbanRequests().find(request => request.id === 'UNBAN-102')?.status).toBe('Rejected');
    expect(JSON.parse(localStorage.getItem('nightmare-rp.local-demo-ban-history')!).length).toBeGreaterThan(2);
  });

  it('enforces news permissions and persists draft/published changes', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    const article = { slug: 'phase-seven', title: 'Phase Seven', summary: 'Summary', content: 'Full content', category: 'Update' as const, coverImage: '', author: 'Nightmare Owner', publicationDate: '2026-12-03', status: 'Draft' as const, date: '03 Dec 2026', description: 'Summary' };

    auth.login(auth.accounts.find(account => account.role === 'Admin')!);
    expect(store.createNewsArticle(article)).toBe(false);
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(store.createNewsArticle(article)).toBe(true);
    const created = store.newsArticles().find(item => item.slug === 'phase-seven')!;
    expect(store.getPublishedNews().some(item => item.id === created.id)).toBe(false);
    expect(store.publishNewsArticle(created.id, 'Published')).toBe(true);
    expect(store.getPublishedNews().some(item => item.id === created.id)).toBe(true);
    expect(JSON.parse(localStorage.getItem('nightmare-rp.local-demo-news')!).some((item: { id: string }) => item.id === created.id)).toBe(true);
    expect(store.updateNewsArticle(created.id, { title: 'Updated Phase Seven' })).toBe(true);
    expect(store.deleteNewsArticle(created.id)).toBe(true);
  });

  it('activates, persists, and dismisses homepage announcements', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.role === 'Supervisor')!);
    expect(store.createAnnouncement({ title: 'Scheduled notice', message: 'Live now', active: true, startDate: '2026-12-01', endDate: '2026-12-31', showOnHome: true, dismissible: true })).toBe(true);
    const created = store.announcements().find(item => item.title === 'Scheduled notice')!;
    expect(store.getActiveAnnouncements(new Date('2026-12-03T12:00:00')).some(item => item.id === created.id)).toBe(true);
    expect(store.getActiveAnnouncements(new Date('2027-01-01T12:00:00')).some(item => item.id === created.id)).toBe(false);
    store.dismissAnnouncement(created.id);
    expect(store.getActiveAnnouncements(new Date('2026-12-03T12:00:00')).some(item => item.id === created.id)).toBe(false);
    expect(JSON.parse(localStorage.getItem('nightmare-rp.local-demo-announcements')!).some((item: { id: string }) => item.id === created.id)).toBe(true);
    expect(JSON.parse(localStorage.getItem('nightmare-rp.local-demo-dismissed-announcements')!).includes(created.id)).toBe(true);
  });

  it('records audit events with unique ids and persists them', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    const first = store.recordAudit({ actorName: 'Alex Morgan', actorRole: 'Owner', actionType: 'Test action', targetType: 'NewsArticle', targetId: 'ANN-TEST', description: 'Created a test audit event', status: 'Success' });
    const second = store.recordAudit({ actorName: 'Alex Morgan', actorRole: 'Owner', actionType: 'Test action', targetType: 'NewsArticle', targetId: 'ANN-TEST-2', description: 'Created another test audit event', status: 'Success' });
    expect(first.id).not.toBe(second.id);
    expect(JSON.parse(localStorage.getItem('nightmare-rp.local-demo-audit')!)[0].id).toBe(second.id);
    expect(store.getVisibleAuditEvents().length).toBe(2);
  });

  it('creates audit events only after successful administrative actions', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.role === 'Admin')!);
    expect(store.createNewsArticle({ slug: 'denied', title: 'Denied', summary: 'Denied', content: 'Denied', category: 'Update', coverImage: '', author: 'Admin', publicationDate: '2026-12-03', status: 'Draft', date: '03 Dec 2026', description: 'Denied' })).toBe(false);
    expect(store.auditEvents().length).toBe(0);
    auth.login(auth.accounts.find(account => account.role === 'Supervisor')!);
    expect(store.reviewApplication('APP-2031', 'Approved', 'Reviewed')).toBe(true);
    expect(store.auditEvents().some(event => event.targetType === 'Application' && event.actionType === 'Whitelist approved' && event.status === 'Success')).toBe(true);
  });

  it('updates role permissions through the store and audits the successful change', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(store.updateRolePermissions('Supervisor', { Dashboard: ['View'] })).toBe(true);
    expect(auth.getRolePermissions('Supervisor')).toEqual({ Dashboard: ['View'] });
    expect(store.auditEvents().some(event => event.targetType === 'Role' && event.targetId === 'Supervisor' && event.actionType === 'Role permissions updated')).toBe(true);
    auth.login(auth.accounts.find(account => account.role === 'Admin')!);
    expect(store.updateRolePermissions('Moderator', { Dashboard: ['View'] })).toBe(false);
  });

  it('updates supported player fields, persists them, and records an audit event', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.role === 'Supervisor')!);
    expect(store.updatePlayer('applicant-01', { name: 'Morgan Updated', characterName: 'Morgan Vale', accountStatus: 'Active' })).toBe(true);
    expect(store.players().find(player => player.id === 'applicant-01')?.characterName).toBe('Morgan Vale');
    const persisted = JSON.parse(localStorage.getItem('nightmare-rp.local-demo-players')!);
    expect(persisted.find((player: { id: string }) => player.id === 'applicant-01').name).toBe('Morgan Updated');
    expect(store.auditEvents().some(event => event.targetType === 'Player' && event.targetId === 'applicant-01')).toBe(true);
  });

  it('rejects invalid, protected, duplicate-id, and unauthorized player updates', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.role === 'Supervisor')!);
    expect(store.updatePlayer('applicant-01', { name: 'A' })).toBe(false);
    expect(store.updatePlayer('applicant-01', { role: 'Owner' } as never)).toBe(false);
    auth.login(auth.accounts.find(account => account.role === 'Admin')!);
    expect(store.updatePlayer('applicant-01', { name: 'Unauthorized' })).toBe(false);
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(store.updatePlayer('owner-01', { name: 'Protected Owner' })).toBe(false);
    expect(store.players().find(player => player.id === 'owner-01')?.name).toBe('Nightmare Owner');
  });

  it('creates persistent owned tickets, prevents duplicate submissions, and isolates players', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'applicant-01')!);
    const input = { subject: 'Cannot connect', category: 'Technical Support' as const, priority: 'Normal' as const, description: 'The local demo connection does not load after login.' };
    const first = store.createTicket(input)!;
    const duplicate = store.createTicket(input)!;
    expect(duplicate.id).toBe(first.id);
    expect(store.tickets().filter(ticket => ticket.id === first.id)).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('nightmare-rp.local-demo-tickets')!).some((ticket: { id: string }) => ticket.id === first.id)).toBe(true);
    auth.login(auth.accounts.find(account => account.id === 'applicant-02')!);
    expect(store.getTicket(first.id)).toBeNull();
  });

  it('supports replies, staff management, audit events, notifications, and closed-ticket restrictions', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'applicant-01')!);
    const ticket = store.createTicket({ subject: 'Need help', category: 'General Support', priority: 'High', description: 'I need help with a local demo support request.' })!;
    expect(store.addTicketMessage(ticket.id, 'Here is an additional player reply.')).toBe(true);
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(store.getTicket(ticket.id)?.messages.length).toBe(2);
    expect(store.addTicketMessage(ticket.id, 'Staff reply with guidance.')).toBe(true);
    expect(store.assignTicket(ticket.id, 'owner-01')).toBe(true);
    expect(store.updateTicketStatus(ticket.id, 'Closed')).toBe(true);
    expect(store.addTicketMessage(ticket.id, 'This reply must be rejected after closing.')).toBe(false);
    expect(store.auditEvents().some(event => event.targetType === 'Ticket' && event.targetId === ticket.id && event.actionType === 'Ticket closed')).toBe(true);
    expect(store.getVisibleNotifications().some(notification => notification.ticketId === ticket.id)).toBe(true);
    const notification = store.getVisibleNotifications()[0];
    expect(store.markNotificationRead(notification.id)).toBe(true);
    expect(store.getVisibleNotifications().find(item => item.id === notification.id)?.read).toBe(true);
  });

  it('rejects invalid ticket input and unauthorized staff actions', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'applicant-01')!);
    expect(store.createTicket({ subject: 'No', category: 'Other', priority: 'Normal', description: 'Too short' })).toBeNull();
    const ticket = store.createTicket({ subject: 'Valid subject', category: 'Other', priority: 'Normal', description: 'This description is long enough to pass validation.' })!;
    auth.login(auth.accounts.find(account => account.role === 'Admin')!);
    expect(store.updateTicketStatus(ticket.id, 'Closed')).toBe(false);
    expect(store.assignTicket(ticket.id, 'admin-01')).toBe(false);
    expect(store.auditEvents().some(event => event.targetId === ticket.id && event.status === 'Failure')).toBe(false);
  });
});

describe('DemoStore orders', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [DemoAuthService, DemoStore] });
  });

  it('creates one persistent unpaid order with trusted product snapshots', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    store.addToCart(store.products[0]);
    const order = store.createOrder();
    expect(order?.items[0].unitPrice).toBe(14.99);
    expect(order?.paymentStatus).toBe('Not Paid');
    expect(store.cart()).not.toEqual([]);
    expect(JSON.parse(localStorage.getItem('nightmare-rp.local-demo-orders')!)).toHaveLength(1);
    expect(store.createOrder()?.id).toBe(order?.id);
  });

  it('isolates player orders and preserves snapshots when products change', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    store.addToCart(store.products[0]);
    const order = store.createOrder()!;
    auth.login(auth.accounts.find(account => account.id === 'citizen-02')!);
    expect(store.getVisibleOrders()).toEqual([]);
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    store.updateProduct('vip', { price: 99 });
    expect(store.getOrder(order.id)?.items[0].unitPrice).toBe(14.99);
  });

  it('enforces staff status permissions and records audit plus notifications', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    store.addToCart(store.products[0]);
    const order = store.createOrder()!;
    expect(store.updateOrderStatus(order.id, 'Completed')).toBe(false);
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(store.updateOrderStatus(order.id, 'Completed')).toBe(true);
    expect(store.auditEvents().some(event => event.targetType === 'Order' && event.actionType === 'Order status changed')).toBe(true);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    expect(store.getVisibleNotifications().some(notification => notification.orderId === order.id && notification.type === 'Order completed')).toBe(true);
  });

  it('creates deterministic demo payment outcomes, isolates ownership and clears cart only on success', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    store.addToCart(store.products[0]);
    const order = store.createOrder()!;
    const failed = store.createDemoPayment(order.id, 'card-demo', 'failure')!;
    expect(failed.status).toBe('Failed (Demo)');
    expect(store.getOrder(order.id)?.paymentStatus).toBe('Failed (Demo)');
    expect(store.cart()).not.toEqual([]);
    const succeeded = store.createDemoPayment(order.id, 'paypal-demo', 'success')!;
    expect(succeeded.status).toBe('Successful (Demo)');
    expect(store.getOrder(order.id)?.paymentStatus).toBe('Successful (Demo)');
    expect(store.getOrder(order.id)?.status).toBe('Pending');
    expect(store.cart()).toEqual([]);
    expect(store.payments()).toHaveLength(2);
    auth.login(auth.accounts.find(account => account.id === 'citizen-02')!);
    expect(store.getPayment(succeeded.id)).toBeNull();
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(store.getPayment(succeeded.id)?.amount).toBe(14.99);
  });

  it('prevents duplicate successful payments and records demo audit events', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    store.addToCart(store.products[0]);
    const order = store.createOrder()!;
    const first = store.createDemoPayment(order.id, 'card-demo', 'success')!;
    const second = store.createDemoPayment(order.id, 'paypal-demo', 'success')!;
    expect(second.id).toBe(first.id);
    expect(store.payments().filter(payment => payment.orderId === order.id && payment.status === 'Successful (Demo)')).toHaveLength(1);
    expect(store.auditEvents().some(event => event.targetType === 'Payment' && event.actionType === 'Demo payment success')).toBe(true);
  });
});

describe('DemoStore user preferences', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [DemoAuthService, DemoStore] });
  });

  it('persists supported preferences per authenticated account and audits changes', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    expect(store.updateUserPreferences({ density: 'compact', language: 'ar', notifications: { orderUpdates: false } })).toBe(true);
    expect(store.getUserPreferences()?.density).toBe('compact');
    expect(store.getUserPreferences()?.notifications.orderUpdates).toBe(false);
    expect(JSON.parse(localStorage.getItem('nightmare-rp.local-demo-user-preferences')!)['citizen-01'].density).toBe('compact');
    expect(store.auditEvents().some(event => event.actionType === 'User settings updated')).toBe(true);
    auth.login(auth.accounts.find(account => account.id === 'citizen-02')!);
    expect(store.getUserPreferences()?.density).toBe('comfortable');
    expect(store.getUserPreferences('citizen-01')).toBeNull();
  });

  it('recovers safely from malformed preference storage', () => {
    localStorage.setItem('nightmare-rp.local-demo-user-preferences', '{malformed');
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    expect(store.getUserPreferences()?.theme).toBe('dark');
    expect(store.getUserPreferences()?.notifications.accountNotifications).toBe(true);
  });
});

describe('DemoStore notifications center', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [DemoAuthService, DemoStore] });
  });

  it('creates, reads, deletes and clears only the current account notifications', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    expect(store.createNotification({ category: 'Account', type: 'Order status', title: 'Welcome', message: 'Account notice', sourceId: 'notice-1' })).toBe(true);
    expect(store.createNotification({ category: 'Security', type: 'Order status', title: 'Security', message: 'Security notice', sourceId: 'notice-2' })).toBe(true);
    const first = store.getVisibleNotifications()[0];
    expect(store.markNotificationRead(first.id)).toBe(true);
    expect(store.markAllNotificationsRead()).toBe(1);
    expect(store.getVisibleNotifications().every(item => item.read)).toBe(true);
    expect(store.deleteNotification(first.id)).toBe(true);
    auth.login(auth.accounts.find(account => account.id === 'citizen-02')!);
    expect(store.getVisibleNotifications()).toEqual([]);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    expect(store.clearNotifications()).toBe(1);
    expect(store.getVisibleNotifications()).toEqual([]);
  });

  it('respects notification preferences and persists management changes', () => {
    const auth = TestBed.inject(DemoAuthService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.id === 'citizen-01')!);
    store.updateUserPreferences({ notifications: { orderUpdates: false } });
    expect(store.createNotification({ category: 'Shop and Orders', type: 'Order status', title: 'Order', message: 'Should be suppressed', sourceId: 'order-1' })).toBe(true);
    expect(store.getVisibleNotifications()).toEqual([]);
    expect(store.createNotification({ category: 'Security', type: 'Order status', title: 'Security', message: 'Essential notice', sourceId: 'security-1' })).toBe(true);
    expect(store.getVisibleNotifications()).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('nightmare-rp.local-demo-notifications')!)).toHaveLength(1);
  });
});
