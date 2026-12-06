import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { API_URL } from '../config/api';
import { DemoPlayer } from '../data/demo-store';
import { DemoModalService } from '../ui/demo-modal.service';

// The staff list of players (GET /players), used by the players and bans admin pages.
// Not providedIn 'root' on purpose: each page lists it in its own providers, so every page
// starts with an empty list and loads it itself (no old list carried from one page to another).
@Injectable()
export class StaffPlayersService {
  private readonly http = inject(HttpClient);
  private readonly modal = inject(DemoModalService);

  readonly players = signal<DemoPlayer[]>([]);

  load(): void {
    this.http
      .get<{ players: { id: string; username: string; displayName: string; role: string; accountStatus: string; whitelistStatus: string; createdAt?: string }[] }>(`${API_URL}/players`, { withCredentials: true })
      .subscribe({
        next: response => {
          this.players.set(response.players.map(item => ({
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
}
