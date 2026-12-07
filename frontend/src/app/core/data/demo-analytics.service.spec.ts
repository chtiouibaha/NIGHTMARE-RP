import { TestBed } from '@angular/core/testing';
import { DemoAuthService } from '../auth/demo-auth.service';
import { DemoAnalyticsService } from './demo-analytics.service';
import { DemoStore } from './demo-store';

describe('DemoAnalyticsService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [DemoAuthService, DemoStore, DemoAnalyticsService] });
  });

  it('calculates supported metrics from source records without fabricating shop transactions', () => {
    const auth = TestBed.inject(DemoAuthService);
    const service = TestBed.inject(DemoAnalyticsService);
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    const report = service.buildReport(service.getRange('all', new Date('2026-12-03T12:00:00Z')));
    expect(report.overview.totalPlayers).toBe(8);
    expect(report.overview.whitelistedPlayers).toBe(6);
    expect(report.whitelist.total).toBe(3);
    expect(report.whitelist.reviewed).toBe(2);
    expect(report.whitelist.approvalRate).toBe(50);
    expect(report.bans.total).toBe(2);
    expect(report.shop.transactionsAvailable).toBe(false);
    expect(report.shop.unavailableReason).toContain('transaction');
  });

  it('aggregates ticket and audit distributions and handles date ranges', () => {
    const auth = TestBed.inject(DemoAuthService);
    const service = TestBed.inject(DemoAnalyticsService);
    const store = TestBed.inject(DemoStore);
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    const now = new Date().toISOString();
    store.tickets.set([{ id: 'TKT-ANALYTICS', reference: '#ANALYT', subject: 'Analytics ticket', description: 'This ticket exists only to test analytics calculations.', category: 'Bug Report', priority: 'Urgent', status: 'Open', creatorPlayerId: 'owner-01', creatorDisplayName: 'Owner', createdAt: now, updatedAt: now, messages: [] }]);
    store.recordAudit({ actorName: 'Owner', actorRole: 'Owner', actionType: 'Ticket created', targetType: 'Ticket', targetId: 'TKT-ANALYTICS', description: 'Created support ticket #ANALYT.', status: 'Success' });
    const all = service.buildReport(service.getRange('all', new Date()));
    expect(all.tickets.categories.some(item => item.label === 'Bug Report' && item.value === 1)).toBe(true);
    expect(all.staff.byAction.some(item => item.label === 'Ticket created')).toBe(true);
    const recent = service.buildReport(service.getRange('7d', new Date('2026-12-03T12:00:00Z')));
    expect(recent.players.registrations).toEqual([]);
  });

  it('protects analytics access and CSV cells from formula injection', () => {
    const auth = TestBed.inject(DemoAuthService);
    const service = TestBed.inject(DemoAnalyticsService);
    const owner = auth.accounts.find(account => account.role === 'Owner')!;
    const admin = auth.accounts.find(account => account.role === 'Admin')!;
    auth.login(owner);
    expect(service.canView(owner)).toBe(true);
    expect(service.canView(admin)).toBe(false);
    expect(service.toCsv({
      range: service.getRange('all'),
      overview: { totalPlayers: 0, whitelistedPlayers: 0, pendingApplications: 0, totalBans: 0, openTickets: 0, closedTickets: 0, publishedNews: 0, activeAnnouncements: 0 },
      players: { whitelist: [], roles: [], accountStatus: [], registrations: [] },
      whitelist: { total: 0, pending: 0, approved: 0, rejected: 0, reviewed: 0, approvalRate: null, rejectionRate: null, trend: [] },
      bans: { total: 0, active: 0, expired: 0, temporary: 0, permanent: 0, unbanRequests: 0, unbanApproved: 0, unbanRejected: 0, trend: [] },
      tickets: { total: 0, statuses: [], categories: [], priorities: [], trend: [], responseTime: '=BAD' },
      staff: { byActor: [], byRole: [], byAction: [], trend: [], note: '' },
      content: { newsTotal: 0, publishedNews: 0, draftNews: 0, activeAnnouncements: 0, inactiveAnnouncements: 0 },
      shop: { productCount: 0, transactionsAvailable: false, unavailableReason: '' }
    })).toContain("'=BAD");
  });
});
