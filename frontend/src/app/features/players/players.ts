import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { API_URL } from '../../core/config/api';

interface Player {
  id: string;
  username: string;
  displayName: string;
  role: string;
  accountStatus: string;
  whitelistStatus: string;
}

@Component({
  selector: 'nr-players',
  standalone: true,
  template: `
    <section style="max-width: 1100px; margin: 0 auto; padding: 48px 24px; min-height: 60vh">
      <h1>Players</h1>

      @if (message()) {
        <p>{{ message() }}</p>
      } @else {
        <table style="width: 100%; text-align: left; border-spacing: 0 12px">
          <thead>
            <tr><th>Name</th><th>Username</th><th>Role</th><th>Account</th><th>Whitelist</th></tr>
          </thead>
          <tbody>
            @for (player of players(); track player.id) {
              <tr>
                <td>{{ player.displayName }}</td>
                <td>{{ player.username }}</td>
                <td>{{ player.role }}</td>
                <td>{{ player.accountStatus }}</td>
                <td>{{ player.whitelistStatus }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    </section>
  `
})
export class Players {
  readonly players = signal<Player[]>([]);
  readonly message = signal('Loading…');

  constructor() {
    inject(HttpClient)
      .get<{ players: Player[] }>(`${API_URL}/players`, { withCredentials: true })
      .subscribe({
        next: response => {
          this.players.set(response.players);
          this.message.set('');
        },
        error: (error: HttpErrorResponse) => {
          if (error.status === 401) this.message.set('Please log in with Discord.');
          else if (error.status === 403) this.message.set('You do not have permission to view players.');
          else this.message.set('Could not load players.');
        }
      });
  }
}