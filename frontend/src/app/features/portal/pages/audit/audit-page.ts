import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, KeyValuePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DemoAuditEvent } from '../../../../core/data/demo-store';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';

type AuditSortKey = 'timestamp' | 'actionType' | 'actorName';

export function filterAuditEvents(events: DemoAuditEvent[], query: string, action: string, role: string, date: string, sort: { key: AuditSortKey; direction: 'asc' | 'desc' }): DemoAuditEvent[] {
  const normalized = query.trim().toLowerCase();
  return events.filter(event => (!normalized || `${event.actorName} ${event.targetType} ${event.targetId} ${event.description} ${event.actionType}`.toLowerCase().includes(normalized)) && (action === 'all' || event.actionType === action) && (role === 'all' || event.actorRole === role) && (!date || event.timestamp.startsWith(date))).sort((left, right) => {
    const result = left[sort.key].localeCompare(right[sort.key]);
    return sort.direction === 'asc' ? result : -result;
  });
}

// Audit logs (/admin/audit). Moved out of PortalPage; same API calls, same template, same styles.
// The server decides which events a role may see (for example player.role_changed is Owner-only).
@Component({
  selector: 'nr-audit-page',
  standalone: true,
  imports: [DatePipe, KeyValuePipe],
  templateUrl: './audit-page.html',
  styleUrl: './audit-page.scss'
})
export class AuditPage {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);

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

  readonly filteredAuditEvents = computed(() => filterAuditEvents(this.realAuditEvents(), this.auditSearch(), this.auditActionFilter(), this.auditRoleFilter(), this.auditDateFilter(), this.auditSort()));
  readonly pagedAuditEvents = computed(() => { const start = (this.auditPage() - 1) * this.auditPageSize; return this.filteredAuditEvents().slice(start, start + this.auditPageSize); });
  readonly auditPageCount = computed(() => Math.max(1, Math.ceil(this.filteredAuditEvents().length / this.auditPageSize)));
  readonly auditActionTypes = computed(() => [...new Set(this.realAuditEvents().map(event => event.actionType))]);
  readonly auditRoles = computed(() => [...new Set(this.realAuditEvents().map(event => event.actorRole))]);

  constructor() {
    this.loadAuditLogs(1);
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  setAuditSearch(value: string): void { this.auditSearch.set(value); this.auditPage.set(1); }
  setAuditActionFilter(value: string): void { this.auditActionFilter.set(value); this.auditPage.set(1); }
  setAuditRoleFilter(value: string): void { this.auditRoleFilter.set(value); this.auditPage.set(1); }
  setAuditDateFilter(value: string): void { this.auditDateFilter.set(value); this.auditPage.set(1); }
  setAuditSort(key: AuditSortKey): void { const current = this.auditSort(); this.auditSort.set({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }); }
  setAuditPage(page: number): void { this.auditPage.set(Math.min(Math.max(page, 1), this.auditPageCount())); }
  openAuditDetails(event: DemoAuditEvent): void { this.selectedAuditEvent.set(event); }
  closeAuditDetails(): void { this.selectedAuditEvent.set(null); }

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
}
