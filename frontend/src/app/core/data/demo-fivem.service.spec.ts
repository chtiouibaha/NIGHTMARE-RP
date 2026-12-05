import { TestBed } from '@angular/core/testing';
import { DemoAuthService } from '../auth/demo-auth.service';
import { DemoFiveMService } from './demo-fivem.service';

describe('DemoFiveMService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [DemoAuthService, DemoFiveMService] });
  });

  it('loads deterministic demo server data without a real endpoint', () => {
    const service = TestBed.inject(DemoFiveMService);
    expect(service.status.demoOnly).toBe(true);
    expect(service.status.serverName).toBe('NIGHTMARE RP');
    expect(service.status.version).toBeNull();
    expect(service.onlinePlayers.length).toBe(4);
    expect(service.resources.length).toBe(5);
    expect(service.events.every(event => event.demoOnly)).toBe(true);
  });

  it('allows only the existing authorized admin route roles to view the page', () => {
    const auth = TestBed.inject(DemoAuthService);
    const service = TestBed.inject(DemoFiveMService);
    const owner = auth.accounts.find(account => account.role === 'Owner')!;
    const admin = auth.accounts.find(account => account.role === 'Admin')!;
    const citizen = auth.accounts.find(account => account.role === 'Citizen')!;
    auth.login(owner);
    expect(service.canView(owner)).toBe(true);
    auth.login(admin);
    expect(service.canView(admin)).toBe(false);
    auth.login(citizen);
    expect(service.canView(citizen)).toBe(false);
  });

  it('does not execute or mutate disabled server controls', () => {
    const auth = TestBed.inject(DemoAuthService);
    const service = TestBed.inject(DemoFiveMService);
    const owner = auth.accounts.find(account => account.role === 'Owner')!;
    const before = service.status;
    expect(service.executeControl('Restart Server', owner)).toBe(false);
    expect(service.status).toEqual(before);
  });
});
