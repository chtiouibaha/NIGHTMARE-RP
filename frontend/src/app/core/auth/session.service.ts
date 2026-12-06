import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { API_URL } from '../config/api';

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  role: string;
  accountStatus: string;
  whitelistStatus: string;
}

const AUTH_URL = `${API_URL}/auth`;

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly userState = signal<SessionUser | null>(null);
  readonly user = this.userState.asReadonly();

  constructor() {
    this.load();
  }

  load(): void {
    this.http
      .get<{ user: SessionUser }>(`${AUTH_URL}/me`, { withCredentials: true })
      .subscribe({
        next: response => this.userState.set(response.user),
        error: () => this.userState.set(null)
      });
  }

  logout(): void {
    this.http
      .post(`${AUTH_URL}/logout`, null, { withCredentials: true })
      .subscribe({
        next: () => this.userState.set(null),
        error: error => console.error('Logout failed', error)
      });
  }
}