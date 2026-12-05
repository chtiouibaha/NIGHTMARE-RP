import { TestBed } from '@angular/core/testing';
import { DemoDiscordService } from './demo-discord.service';
import { DemoAccount } from '../auth/demo-auth.service';

describe('DemoDiscordService', () => {
  const account: DemoAccount = { id: 'citizen-01', name: 'Sam Carter', role: 'Whitelisted Citizen', whitelist: true, discord: 'samc#8812', citizenId: 'NR-1042' };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [DemoDiscordService] });
  });

  it('keeps stored usernames separate from verified Discord connections', () => {
    const service = TestBed.inject(DemoDiscordService);
    const status = service.accountStatus(account);
    expect(status.state).toBe('Not Connected');
    expect(status.username).toBe('samc#8812');
    expect(status.linked).toBe(false);
    expect(status.accountId).toBeUndefined();
    expect(status.demoOnly).toBe(true);
  });

  it('does not expose an invite or live member counts when configuration is missing', () => {
    const service = TestBed.inject(DemoDiscordService);
    expect(service.server().inviteUrl).toBeNull();
    expect(service.server().memberCount).toBeNull();
    expect(service.server().onlineMemberCount).toBeNull();
    expect(service.integration().serverId).toBeNull();
    expect(service.integration().bot).toBe('Missing');
    expect(service.integration().oauth).toBe('Demo only');
  });

  it('persists demo unavailable notifications without creating a fake sync event', () => {
    const service = TestBed.inject(DemoDiscordService);
    service.addDemoUnavailableNotification();
    service.addDemoUnavailableNotification();
    expect(service.notifications()).toHaveLength(1);
    expect(service.notifications()[0].demoOnly).toBe(true);
    expect(service.notifications()[0].type).toBe('Integration unavailable');
    expect(service.integration().lastSync).toBeNull();
    service.markNotificationRead(service.notifications()[0].id);
    expect(service.unreadNotifications()).toHaveLength(0);
  });
});
