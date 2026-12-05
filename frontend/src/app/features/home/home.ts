import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { DemoStore } from '../../core/data/demo-store';
import { DemoDiscordService } from '../../core/integrations/demo-discord.service';

@Component({
  selector: 'nr-home',
  standalone: true,
  imports: [TranslocoPipe, RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss'
})
export class Home {
  readonly store = inject(DemoStore);
  readonly discord = inject(DemoDiscordService);
  private readonly announcementRefresh = signal(0);
  readonly activeAnnouncements = computed(() => { this.announcementRefresh(); return this.store.getActiveAnnouncements(); });

  dismissAnnouncement(id: string): void {
    this.store.dismissAnnouncement(id);
    this.announcementRefresh.update(value => value + 1);
  }
}
