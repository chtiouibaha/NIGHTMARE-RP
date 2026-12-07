import { Component, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DemoApplication } from '../../../../core/data/demo-store';
import { SessionService } from '../../../../core/auth/session.service';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { sendOnce } from '../../../../core/ui/send-once';

// Whitelist applications (/admin/applications). Moved out of PortalPage; same requests, same template and styles.
// canManageApplications only hides the buttons: the backend checks the permission on every decision.
@Component({
  selector: 'nr-applications-page',
  standalone: true,
  templateUrl: './applications-page.html',
  styleUrl: './applications-page.scss'
})
export class ApplicationsPage {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);
  readonly session = inject(SessionService);

  readonly applicationSearch = signal('');
  // True while a write (save, delete, decision) is in flight: a second click sends nothing.
  readonly sending = signal(false);
  readonly applicationStatusFilter = signal<'all' | DemoApplication['status']>('all');
  readonly selectedApplication = signal<DemoApplication | null>(null);
  readonly realApplications = signal<DemoApplication[]>([]);
  readonly applicationReviewReason = signal('');
  readonly canManageApplications = computed(() => ['Owner', 'Supervisor'].includes(this.session.user()?.role ?? ''));
  readonly filteredApplications = computed(() => {
    const query = this.applicationSearch().trim().toLowerCase();
    const status = this.applicationStatusFilter();
    return this.realApplications().filter(application =>
      (!query || `${application.applicantName} ${application.discord} ${application.id}`.toLowerCase().includes(query))
      && (status === 'all' || application.status === status)
    );
  });

  constructor() {
    this.loadApplications();
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  setApplicationSearch(value: string): void { this.applicationSearch.set(value); }
  setApplicationStatusFilter(value: string): void { this.applicationStatusFilter.set(value as 'all' | DemoApplication['status']); }
  openApplicationDetails(application: DemoApplication): void { this.selectedApplication.set(application); this.applicationReviewReason.set(application.notes); }
  closeApplicationDetails(): void { this.selectedApplication.set(null); this.applicationReviewReason.set(''); }
  setApplicationReviewReason(value: string): void { this.applicationReviewReason.set(value); }

  requestApplicationDecision(application: DemoApplication, decision: 'Approved' | 'Rejected'): void {
    if (this.sending()) return; // a write from this page is still in flight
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

    sendOnce(this.sending, () => this.http.post(`${API_URL}/whitelist/applications/${id}/${action}`, { notes }, { withCredentials: true }), {
      next: () => {
        this.closeApplicationDetails();
        this.loadApplications();
        this.session.load();
        this.modal.open({ title: `Application ${decision.toLowerCase()}`, message: 'The decision was saved.', tone: 'success' });
      },
      error: (error: HttpErrorResponse) => this.modal.open({ title: 'Decision not saved', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
    });
  }
}
