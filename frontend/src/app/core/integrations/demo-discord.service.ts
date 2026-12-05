import { Injectable, computed, signal } from '@angular/core';
import { DemoAccount } from '../auth/demo-auth.service';

export type DemoDiscordConnectionState = 'Not Connected' | 'Connected' | 'Pending' | 'Error';

export interface DemoDiscordAccountStatus {
  state: DemoDiscordConnectionState;
  linked: boolean;
  username?: string;
  accountId?: string;
  lastSync?: string;
  demoOnly: true;
}

export interface DemoDiscordServerStatus {
  serverName: string;
  connected: false;
  memberCount: number | null;
  onlineMemberCount: number | null;
  lastUpdated: string | null;
  inviteUrl: string | null;
  demoOnly: true;
}

export interface DemoDiscordIntegrationSettings {
  serverId: string | null;
  bot: 'Missing' | 'Demo only' | 'Configured';
  oauth: 'Missing' | 'Demo only' | 'Configured';
  inviteUrl: string | null;
  lastSync: string | null;
}

export interface DemoDiscordNotification {
  id: string;
  type: 'Account linked' | 'Account unlinked' | 'Synchronization completed' | 'Integration unavailable';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  demoOnly: true;
}

const NOTIFICATION_KEY = 'nightmare-rp.local-demo-discord-notifications';

@Injectable({ providedIn: 'root' })
export class DemoDiscordService {
  readonly server = signal<DemoDiscordServerStatus>({
    serverName: 'NIGHTMARE RP Discord',
    connected: false,
    memberCount: null,
    onlineMemberCount: null,
    lastUpdated: null,
    inviteUrl: null,
    demoOnly: true
  });

  readonly integration = signal<DemoDiscordIntegrationSettings>({
    serverId: null,
    bot: 'Missing',
    oauth: 'Demo only',
    inviteUrl: null,
    lastSync: null
  });

  readonly notifications = signal<DemoDiscordNotification[]>(this.restoreNotifications());
  readonly unreadNotifications = computed(() => this.notifications().filter(item => !item.read));

  accountStatus(account: DemoAccount | null): DemoDiscordAccountStatus {
    return {
      state: 'Not Connected',
      linked: false,
      username: account?.discord,
      accountId: undefined,
      lastSync: undefined,
      demoOnly: true
    };
  }

  markNotificationRead(id: string): void {
    this.notifications.update(items => items.map(item => item.id === id ? { ...item, read: true } : item));
    this.saveNotifications();
  }

  addDemoUnavailableNotification(): void {
    const type = 'Integration unavailable' as const;
    if (this.notifications().some(item => item.type === type)) return;
    this.notifications.update(items => [{
      id: 'discord-demo-unavailable',
      type,
      title: 'Discord integration unavailable',
      message: 'Discord services are not connected in this frontend demo.',
      createdAt: new Date().toISOString(),
      read: false,
      demoOnly: true
    }, ...items]);
    this.saveNotifications();
  }

  private saveNotifications(): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem(NOTIFICATION_KEY, JSON.stringify(this.notifications()));
  }

  private restoreNotifications(): DemoDiscordNotification[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const parsed = JSON.parse(localStorage.getItem(NOTIFICATION_KEY) ?? '[]') as unknown;
      return Array.isArray(parsed) ? parsed.filter(item => item && typeof item.id === 'string' && item.demoOnly === true) as DemoDiscordNotification[] : [];
    } catch {
      return [];
    }
  }
}
