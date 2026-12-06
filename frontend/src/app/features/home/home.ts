import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { API_URL } from '../../core/config/api';
import { DemoStore } from '../../core/data/demo-store';
import { DemoDiscordService } from '../../core/integrations/demo-discord.service';

@Component({
  selector: 'nr-home',
  standalone: true,
  imports: [TranslocoPipe, RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss'
})
export class Home implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly notices = signal<{ id: string; title: string; message: string; dismissible: boolean }[]>([]);
  private readonly dismissed = signal<string[]>(this.readDismissed());
  readonly store = inject(DemoStore);
  readonly discord = inject(DemoDiscordService);
  readonly activeAnnouncements = computed(() => this.notices().filter(item => !this.dismissed().includes(item.id)));

  ngOnInit(): void {
    this.http.get<{ announcements: { id: string; title: string; message: string; dismissible: boolean }[] }>(`${API_URL}/announcements/active`).subscribe({
      next: response => this.notices.set(response.announcements),
      error: () => this.notices.set([])
    });
  }

  private readDismissed(): string[] {
    try { return JSON.parse(localStorage.getItem('nightmare.dismissedNotices') ?? '[]') as string[]; } catch { return []; }
  }

  dismissAnnouncement(id: string): void {
    this.dismissed.update(list => [...list, id]);
    try { localStorage.setItem('nightmare.dismissedNotices', JSON.stringify(this.dismissed())); } catch { /* storage unavailable */ }
  }
}
