import { Injectable, inject } from '@angular/core';
import { DemoAccount, DemoAuthService } from '../auth/demo-auth.service';

export type DemoFiveMServerState = 'Online' | 'Offline' | 'Starting' | 'Restarting' | 'Maintenance';
export type DemoFiveMResourceState = 'Started' | 'Stopped' | 'Error';

export interface DemoFiveMServerStatus {
  demoOnly: true;
  serverName: 'NIGHTMARE RP';
  serverType: 'FiveM';
  state: DemoFiveMServerState;
  version: string | null;
  uptime: string;
  lastUpdated: string;
  maxCapacity: number;
}

export interface DemoFiveMOnlinePlayer {
  id: number;
  name: string;
  characterName?: string;
  discord?: string;
  connectionDuration: string;
  ping: number | null;
  job?: string;
  status: 'Active' | 'Loading' | 'Idle';
}

export interface DemoFiveMResource {
  name: string;
  state: DemoFiveMResourceState;
  category: string;
  lastUpdated: string;
}

export interface DemoFiveMServerEvent {
  id: string;
  type: string;
  description: string;
  timestamp: string;
  status: 'Recorded' | 'Informational';
  demoOnly: true;
}

@Injectable({ providedIn: 'root' })
export class DemoFiveMService {
  private readonly auth = inject(DemoAuthService);

  readonly status: DemoFiveMServerStatus = {
    demoOnly: true,
    serverName: 'NIGHTMARE RP',
    serverType: 'FiveM',
    state: 'Online',
    version: null,
    uptime: '2 days, 04 hours',
    lastUpdated: '03 Dec 2026, 18:00',
    maxCapacity: 64
  };

  readonly onlinePlayers: DemoFiveMOnlinePlayer[] = [
    { id: 12, name: 'Alex Morgan', characterName: 'Alex Morgan', discord: 'alexm#2041', connectionDuration: '01h 42m', ping: 48, job: 'Mechanic', status: 'Active' },
    { id: 27, name: 'Sam Carter', characterName: 'Sam Carter', discord: 'samc#8812', connectionDuration: '00h 58m', ping: 72, job: 'Paramedic', status: 'Active' },
    { id: 41, name: 'Jordan Blake', characterName: 'Jordan Blake', discord: 'jblake#1180', connectionDuration: '02h 15m', ping: 61, job: 'Police', status: 'Idle' },
    { id: 56, name: 'Taylor Reed', characterName: 'Taylor Reed', discord: 'treed#5301', connectionDuration: '00h 19m', ping: null, job: undefined, status: 'Loading' }
  ];

  readonly resources: DemoFiveMResource[] = [
    { name: 'nightmare-core', state: 'Started', category: 'Core', lastUpdated: '03 Dec 2026, 17:58' },
    { name: 'nightmare-vehicles', state: 'Started', category: 'Gameplay', lastUpdated: '03 Dec 2026, 17:55' },
    { name: 'nightmare-voice', state: 'Started', category: 'Communication', lastUpdated: '03 Dec 2026, 17:51' },
    { name: 'nightmare-events', state: 'Stopped', category: 'Gameplay', lastUpdated: '03 Dec 2026, 16:20' },
    { name: 'nightmare-admin', state: 'Error', category: 'Administration', lastUpdated: '03 Dec 2026, 15:44' }
  ];

  readonly events: DemoFiveMServerEvent[] = [
    { id: 'FIVEM-EVT-001', type: 'Server started', description: 'Demo server status changed to Online.', timestamp: '03 Dec 2026, 13:56', status: 'Recorded', demoOnly: true },
    { id: 'FIVEM-EVT-002', type: 'Player joined', description: 'A demo player joined the server session.', timestamp: '03 Dec 2026, 17:41', status: 'Informational', demoOnly: true },
    { id: 'FIVEM-EVT-003', type: 'Resource status changed', description: 'nightmare-events is shown as Stopped in demo data.', timestamp: '03 Dec 2026, 16:20', status: 'Informational', demoOnly: true },
    { id: 'FIVEM-EVT-004', type: 'Player disconnected', description: 'A demo player disconnected from the session.', timestamp: '03 Dec 2026, 16:05', status: 'Informational', demoOnly: true }
  ];

  canView(account: DemoAccount | null = this.auth.currentAccount()): boolean {
    return this.auth.canAccessAdminPage('fivem', account);
  }

  executeControl(_control: 'Start Server' | 'Stop Server' | 'Restart Server' | 'Enable Maintenance' | 'Disable Maintenance', account: DemoAccount | null = this.auth.currentAccount()): boolean {
    if (!this.canView(account)) return false;
    return false;
  }
}
