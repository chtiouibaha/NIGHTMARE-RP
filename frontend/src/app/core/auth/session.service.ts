import { HttpClient, HttpErrorResponse } from '@angular/common/http';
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

// loading: /auth/me has not answered yet. inactive: the server answered 403 (banned or suspended account).
export type SessionState = 'loading' | 'logged-in' | 'logged-out' | 'inactive';

const AUTH_URL = `${API_URL}/auth`;

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly userState = signal<SessionUser | null>(null);
  readonly user = this.userState.asReadonly();
  private readonly stateSignal = signal<SessionState>('loading');
  readonly state = this.stateSignal.asReadonly();

  constructor() {
    this.load();
  }

  load(): void {
    this.http
      .get<{ user: SessionUser }>(`${AUTH_URL}/me`, { withCredentials: true })
      .subscribe({
        next: response => { this.userState.set(response.user); this.stateSignal.set('logged-in'); },
        error: (error: HttpErrorResponse) => { this.userState.set(null); this.stateSignal.set(error.status === 403 ? 'inactive' : 'logged-out'); }
      });
  }

  logout(): void {
    this.http
      .post(`${AUTH_URL}/logout`, null, { withCredentials: true })
      .subscribe({
        next: () => { this.userState.set(null); this.stateSignal.set('logged-out'); },
        error: error => console.error('Logout failed', error)
      });
  }
}