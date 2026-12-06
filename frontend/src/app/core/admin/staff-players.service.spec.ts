import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../config/api';
import { DemoModalService } from '../ui/demo-modal.service';
import { StaffPlayersService } from './staff-players.service';

const player = (id: string, extra: Record<string, unknown> = {}) => ({
  id, username: `user_${id}`, displayName: `Player ${id}`, role: 'Citizen', accountStatus: 'active', whitelistStatus: 'approved', createdAt: '2026-12-01T10:00:00.000Z', ...extra
});

describe('StaffPlayersService', () => {
  let http: HttpTestingController;
  let service: StaffPlayersService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), StaffPlayersService] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(StaffPlayersService);
  });

  afterEach(() => http.verify());

  it('starts empty and sends nothing until load() is called', () => {
    expect(service.players()).toEqual([]);
    http.expectNone(`${API_URL}/players`);
  });

  it('loads GET /players with credentials and maps the statuses like PortalPage did', () => {
    service.load();
    const request = http.expectOne(`${API_URL}/players`);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ players: [
      player('1'),
      player('2', { whitelistStatus: 'pending', accountStatus: 'suspended', role: 'Moderator' }),
      player('3', { whitelistStatus: 'rejected', accountStatus: 'banned', createdAt: undefined })
    ] });
    expect(service.players().map(item => [item.id, item.name, item.discord, item.role, item.whitelistStatus, item.accountStatus])).toEqual([
      ['1', 'Player 1', 'user_1', 'Citizen', 'Whitelisted', 'Active'],
      ['2', 'Player 2', 'user_2', 'Moderator', 'Pending', 'Suspended'],
      ['3', 'Player 3', 'user_3', 'Citizen', 'Not whitelisted', 'Suspended']
    ]);
    expect(service.players()[0].registeredAt).toBe(new Date('2026-12-01T10:00:00.000Z').toLocaleDateString());
    expect(service.players()[2].registeredAt).toBe('—');
    expect(service.players()[0]).toMatchObject({ citizenId: '—', lastActivity: '—', whitelistHistory: [], moderationHistory: [] });
  });

  it('shows the error message and keeps the current list when the request fails', () => {
    const open = vi.spyOn(TestBed.inject(DemoModalService), 'open');
    service.load();
    http.expectOne(`${API_URL}/players`).flush({ players: [player('1')] });
    service.load();
    http.expectOne(`${API_URL}/players`).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    expect(open).toHaveBeenCalledWith({ title: 'Could not load players', message: 'Log in with Discord again and refresh the page.', tone: 'warning' });
    expect(service.players().map(item => item.id)).toEqual(['1']);
  });

  it('gives each page its own list (one instance per provider)', () => {
    const parent = TestBed.inject(Injector);
    const other = Injector.create({ providers: [StaffPlayersService], parent }).get(StaffPlayersService);
    service.load();
    http.expectOne(`${API_URL}/players`).flush({ players: [player('1')] });
    expect(other).not.toBe(service);
    expect(other.players()).toEqual([]);
  });
});
