import { Injectable, inject } from '@angular/core';
import { DemoAuthService } from '../auth/demo-auth.service';
import { DemoAnnouncement, DemoApplication, DemoAuditEvent, DemoBan, DemoNewsArticle, DemoPlayer, DemoStore, DemoTicket, DemoUnbanRequest } from './demo-store';

export type AnalyticsRangeKey = '7d' | '30d' | '90d' | 'all';
export interface AnalyticsRange { key: AnalyticsRangeKey; label: string; from: Date | null; to: Date; }
export interface AnalyticsBucket { label: string; value: number; }
export interface DemoAnalyticsReport {
  range: AnalyticsRange;
  overview: { totalPlayers: number; whitelistedPlayers: number; pendingApplications: number; totalBans: number; openTickets: number; closedTickets: number; publishedNews: number; activeAnnouncements: number; };
  players: { whitelist: AnalyticsBucket[]; roles: AnalyticsBucket[]; accountStatus: AnalyticsBucket[]; registrations: AnalyticsBucket[]; };
  whitelist: { total: number; pending: number; approved: number; rejected: number; reviewed: number; approvalRate: any; rejectionRate: any; trend: AnalyticsBucket[]; };
  bans: { total: number; active: number; expired: number; temporary: number; permanent: number; unbanRequests: number; unbanApproved: number; unbanRejected: number; trend: AnalyticsBucket[]; };
  tickets: { total: number; statuses: AnalyticsBucket[]; categories: AnalyticsBucket[]; priorities: AnalyticsBucket[]; trend: AnalyticsBucket[]; responseTime: string; };
  staff: { byActor: AnalyticsBucket[]; byRole: AnalyticsBucket[]; byAction: AnalyticsBucket[]; trend: AnalyticsBucket[]; note: string; };
  content: { newsTotal: number; publishedNews: number; draftNews: number; activeAnnouncements: number; inactiveAnnouncements: number; };
  shop: { productCount: number; transactionsAvailable: false; unavailableReason: string; };
}

const STATUS_BUCKETS = ['Active', 'Pending', 'Suspended', 'Inactive'];
const parseDate = (value: string | undefined): Date | null => {
  if (!value || value === '—' || value === 'Permanent' || value === 'Unavailable') return null;
  const parsed = new Date(value.includes('T') ? value : /^\d{2} \w{3} \d{4}$/.test(value) ? `${value} 00:00:00` : value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

@Injectable({ providedIn: 'root' })
export class DemoAnalyticsService {
  private readonly store = inject(DemoStore);
  private readonly auth = inject(DemoAuthService);

  canView(account = this.auth.currentAccount()): boolean {
    return this.auth.canAccessAdminPage('analytics', account);
  }

  getRange(key: AnalyticsRangeKey, now = new Date()): AnalyticsRange {
    const days = key === '7d' ? 7 : key === '30d' ? 30 : key === '90d' ? 90 : null;
    const from = days === null ? null : new Date(now.getTime() - days * 86_400_000);
    return { key, label: key === 'all' ? 'All time' : `Last ${days} days`, from, to: now };
  }

  buildReport(range: AnalyticsRange = this.getRange('all')): DemoAnalyticsReport {
    const players = this.store.players();
    const applications = this.store.applications();
    const bans = this.store.bans();
    const unbans = this.store.unbanRequests();
    const tickets = this.store.tickets();
    const audits = this.store.auditEvents();
    const news = this.store.newsArticles();
    const announcements = this.store.announcements();
    const inRange = (value: string | undefined) => { const date = parseDate(value); return !range.from || !date || (date >= range.from && date <= range.to); };
    const count = <T>(items: T[], predicate: (item: T) => boolean) => items.filter(predicate).length;
    const reviewed = count(applications, item => item.status === 'Approved' || item.status === 'Rejected');
    const activeAnnouncements = announcements.filter(item => this.store.isAnnouncementActive(item, range.to)).length;
    const ticketStatus = ['Open', 'In Progress', 'Waiting for Player', 'Waiting for Staff', 'Closed'].map(status => ({ label: status, value: count(tickets, item => item.status === status && inRange(item.createdAt)) }));
    return {
      range,
      overview: {
        totalPlayers: players.length,
        whitelistedPlayers: count(players, item => item.whitelistStatus === 'Whitelisted'),
        pendingApplications: count(applications, item => item.status === 'Pending' && inRange(item.applicationDate)),
        totalBans: count(bans, item => inRange(item.startDate)),
        openTickets: count(tickets, item => item.status !== 'Closed' && inRange(item.createdAt)),
        closedTickets: count(tickets, item => item.status === 'Closed' && inRange(item.createdAt)),
        publishedNews: count(news, item => item.status === 'Published' && inRange(item.publicationDate)),
        activeAnnouncements
      },
      players: {
        whitelist: this.bucket(['Whitelisted', 'Pending', 'Not whitelisted'], value => count(players, item => item.whitelistStatus === value)),
        roles: this.bucket([...new Set(players.map(item => item.role))], value => count(players, item => item.role === value)),
        accountStatus: this.bucket(STATUS_BUCKETS, value => count(players, item => item.accountStatus === value)),
        registrations: this.dateBuckets(players.map(item => item.registeredAt).filter(date => inRange(date)))
      },
      whitelist: {
        total: count(applications, item => inRange(item.applicationDate)),
        pending: count(applications, item => item.status === 'Pending' && inRange(item.applicationDate)),
        approved: count(applications, item => item.status === 'Approved' && inRange(item.applicationDate)),
        rejected: count(applications, item => item.status === 'Rejected' && inRange(item.applicationDate)),
        reviewed,
        approvalRate: reviewed ? count(applications, item => item.status === 'Approved') / reviewed * 100 : null,
        rejectionRate: reviewed ? count(applications, item => item.status === 'Rejected') / reviewed * 100 : null,
        trend: this.dateBuckets(applications.map(item => item.applicationDate).filter(date => inRange(date)))
      },
      bans: {
        total: count(bans, item => inRange(item.startDate)),
        active: count(bans, item => item.status === 'Active' && inRange(item.startDate)),
        expired: count(bans, item => item.status === 'Expired' && inRange(item.startDate)),
        temporary: count(bans, item => item.type === 'Temporary' && inRange(item.startDate)),
        permanent: count(bans, item => item.type === 'Permanent' && inRange(item.startDate)),
        unbanRequests: count(unbans, item => inRange(item.submissionDate)),
        unbanApproved: count(unbans, item => item.status === 'Approved' && inRange(item.submissionDate)),
        unbanRejected: count(unbans, item => item.status === 'Rejected' && inRange(item.submissionDate)),
        trend: this.dateBuckets(bans.map(item => item.startDate).filter(date => inRange(date)))
      },
      tickets: {
        total: count(tickets, item => inRange(item.createdAt)),
        statuses: ticketStatus,
        categories: this.bucket([...new Set(tickets.map(item => item.category))], value => count(tickets, item => item.category === value && inRange(item.createdAt))),
        priorities: this.bucket([...new Set(tickets.map(item => item.priority))], value => count(tickets, item => item.priority === value && inRange(item.createdAt))),
        trend: this.dateBuckets(tickets.map(item => item.createdAt).filter(date => inRange(date))),
        responseTime: 'Unavailable'
      },
      staff: {
        byActor: this.bucket([...new Set(audits.map(item => item.actorName))], value => count(audits, item => item.actorName === value && inRange(item.timestamp))),
        byRole: this.bucket([...new Set(audits.map(item => item.actorRole))], value => count(audits, item => item.actorRole === value && inRange(item.timestamp))),
        byAction: this.bucket([...new Set(audits.map(item => item.actionType))], value => count(audits, item => item.actionType === value && inRange(item.timestamp))),
        trend: this.dateBuckets(audits.map(item => item.timestamp).filter(date => inRange(date))),
        note: 'Recorded audit events only; counts do not measure staff performance or all real-world activity.'
      },
      content: {
        newsTotal: news.length,
        publishedNews: count(news, item => item.status === 'Published'),
        draftNews: count(news, item => item.status === 'Draft'),
        activeAnnouncements,
        inactiveAnnouncements: announcements.length - activeAnnouncements
      },
      shop: { productCount: this.store.products.length, transactionsAvailable: false, unavailableReason: 'No order or transaction model exists in the current frontend.' }
    };
  }

  toCsv(report: DemoAnalyticsReport): string {
    const rows: Array<[string, string | number | null]> = [
      ['Metric', 'Value'], ['Date range', report.range.label], ['Total registered players', report.overview.totalPlayers], ['Whitelisted players', report.overview.whitelistedPlayers], ['Pending applications', report.overview.pendingApplications], ['Total bans', report.overview.totalBans], ['Open tickets', report.overview.openTickets], ['Closed tickets', report.overview.closedTickets], ['Published news', report.overview.publishedNews], ['Active announcements', report.overview.activeAnnouncements], ['Whitelist approval rate', report.whitelist.approvalRate === null ? 'Unavailable' : `${report.whitelist.approvalRate.toFixed(1)}%`], ['Ticket response time', report.tickets.responseTime], ['Shop transactions', 'Unavailable']
    ];
    return rows.map(row => row.map(value => this.csvCell(String(value ?? ''))).join(',')).join('\r\n');
  }

  private bucket(labels: string[], value: (label: string) => number): AnalyticsBucket[] { return labels.map(label => ({ label, value: value(label) })).filter(item => item.value > 0); }

  private dateBuckets(values: string[]): AnalyticsBucket[] {
    const counts = new Map<string, number>();
    for (const value of values) { const date = parseDate(value); if (!date) continue; const label = date.toISOString().slice(0, 10); counts.set(label, (counts.get(label) ?? 0) + 1); }
    return [...counts.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([label, value]) => ({ label, value }));
  }

  private csvCell(value: string): string {
    const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  }
}
