import { DemoAuthService } from './demo-auth.service';

describe('DemoAuthService role access', () => {
  let auth: DemoAuthService;

  beforeEach(() => {
    localStorage.clear();
    auth = new DemoAuthService();
  });

  it('allows Owner and Admin to access every admin module', () => {
    for (const account of auth.accounts.filter(item => ['Owner', 'Admin'].includes(item.role))) {
      auth.login(account);
      expect(auth.canAccessAdminPage('integrations')).toBe(true);
      expect(auth.canAccessAdminPage('orders')).toBe(account.role === 'Owner');
    }
  });

  it('limits Supervisor to operational moderation modules', () => {
    auth.login(auth.accounts.find(account => account.role === 'Supervisor')!);

    expect(auth.canAccessAdminPage('players')).toBe(true);
    expect(auth.canAccessAdminPage('applications')).toBe(true);
    expect(auth.canAccessAdminPage('announcements')).toBe(true);
    expect(auth.canAccessAdminPage('roles')).toBe(false);
    expect(auth.canAccessAdminPage('orders')).toBe(false);
  });

  it('limits Moderator to player, ban, and audit modules', () => {
    auth.login(auth.accounts.find(account => account.role === 'Moderator')!);

    expect(auth.canAccessAdminPage('players')).toBe(true);
    expect(auth.canAccessAdminPage('bans')).toBe(true);
    expect(auth.canAccessAdminPage('audit')).toBe(true);
    expect(auth.canAccessAdminPage('applications')).toBe(true);
    expect(auth.canAccessAdminPage('integrations')).toBe(false);
  });

  it('denies unauthenticated and citizen accounts', () => {
    expect(auth.canAccessAdminPage('admin')).toBe(false);

    auth.login(auth.accounts.find(account => account.role === 'Citizen')!);
    expect(auth.canAccessAdminPage('admin')).toBe(false);
    expect(auth.canAccessAdminPage('players')).toBe(false);
  });

  it('allows only Owner and Supervisor to manage news', () => {
    for (const account of auth.accounts.filter(item => ['Owner', 'Supervisor'].includes(item.role))) {
      auth.login(account);
      expect(auth.canManageNews()).toBe(true);
    }
    for (const account of auth.accounts.filter(item => ['Admin', 'Moderator'].includes(item.role))) {
      auth.login(account);
      expect(auth.canManageNews()).toBe(false);
    }
  });

  it('allows only Owner to manage shop products', () => {
    for (const account of auth.accounts.filter(item => item.role !== 'Owner')) {
      auth.login(account);
      expect(auth.canManageShop()).toBe(false);
    }
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(auth.canManageShop()).toBe(true);
  });

  it('allows only Owner and Supervisor to manage bans', () => {
    for (const account of auth.accounts.filter(item => ['Owner', 'Supervisor'].includes(item.role))) {
      auth.login(account);
      expect(auth.canManageBans()).toBe(true);
    }
    for (const account of auth.accounts.filter(item => ['Admin', 'Moderator'].includes(item.role))) {
      auth.login(account);
      expect(auth.canManageBans()).toBe(false);
    }
  });

  it('scopes audit visibility to targets available to each staff role', () => {
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(auth.canViewAuditTarget('Role')).toBe(true);
    auth.login(auth.accounts.find(account => account.role === 'Supervisor')!);
    expect(auth.canViewAuditTarget('Application')).toBe(true);
    expect(auth.canViewAuditTarget('Role')).toBe(false);
    auth.login(auth.accounts.find(account => account.role === 'Moderator')!);
    expect(auth.canViewAuditTarget('Ban')).toBe(true);
    auth.login(auth.accounts.find(account => account.role === 'Citizen')!);
    expect(auth.canViewAuditTarget('Ban')).toBe(false);
  });

  it('keeps persisted display-name updates after restoring the demo account', () => {
    const account = auth.accounts.find(item => item.id === 'citizen-01')!;
    auth.login(account);
    expect(auth.updateCurrentDisplayName('Nightmare Citizen')).toBe(true);

    const restored = new DemoAuthService();
    expect(restored.currentAccount()?.id).toBe(account.id);
    expect(restored.currentAccount()?.name).toBe('Nightmare Citizen');
    expect(restored.currentAccount()?.role).toBe(account.role);
  });

  it('maps ticket and order audit targets to their existing staff modules', () => {
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(auth.canViewAuditTarget('Ticket')).toBe(true);
    expect(auth.canViewAuditTarget('Order')).toBe(true);
    expect(auth.canViewAuditTarget('Payment')).toBe(true);

    auth.login(auth.accounts.find(account => account.role === 'Moderator')!);
    expect(auth.canViewAuditTarget('Ticket')).toBe(false);
    expect(auth.canViewAuditTarget('Order')).toBe(false);
  });

  it('loads and persists role permissions while protecting Owner', () => {
    const owner = auth.accounts.find(account => account.role === 'Owner')!;
    const supervisor = auth.accounts.find(account => account.role === 'Supervisor')!;
    auth.login(owner);
    const changed = { Dashboard: ['View' as const], 'Audit Logs': ['View' as const] };
    expect(auth.updateRolePermissions('Supervisor', changed)).toBe(true);
    expect(auth.updateRolePermissions('Owner', {})).toBe(false);
    const restored = new DemoAuthService();
    expect(restored.getRolePermissions('Supervisor')).toEqual(changed);
    restored.login(supervisor);
    expect(restored.updateRolePermissions('Admin', changed)).toBe(false);
  });

  it('allows player edits only for roles with the existing Players edit permission', () => {
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(auth.canManagePlayers()).toBe(true);
    auth.login(auth.accounts.find(account => account.role === 'Supervisor')!);
    expect(auth.canManagePlayers()).toBe(true);
    auth.login(auth.accounts.find(account => account.role === 'Admin')!);
    expect(auth.canManagePlayers()).toBe(false);
    auth.login(auth.accounts.find(account => account.role === 'Moderator')!);
    expect(auth.canManagePlayers()).toBe(false);
    auth.login(auth.accounts.find(account => account.role === 'Citizen')!);
    expect(auth.canManagePlayers()).toBe(false);
  });

  it('keeps ticket access explicit for staff while allowing citizens to manage their own tickets', () => {
    auth.login(auth.accounts.find(account => account.role === 'Owner')!);
    expect(auth.canAccessAdminPage('tickets')).toBe(true);
    expect(auth.canAssignTickets()).toBe(true);
    auth.login(auth.accounts.find(account => account.role === 'Admin')!);
    expect(auth.canAccessAdminPage('tickets')).toBe(false);
    auth.login(auth.accounts.find(account => account.role === 'Citizen')!);
    expect(auth.canCreateOwnTickets()).toBe(true);
    expect(auth.canReplyToOwnTickets()).toBe(true);
  });

  it('updates only the current display name and protects identity fields', () => {
    const account = auth.accounts.find(item => item.id === 'citizen-01')!;
    auth.login(account);
    expect(auth.updateCurrentDisplayName('Nightmare Citizen')).toBe(true);
    expect(auth.currentAccount()?.name).toBe('Nightmare Citizen');
    expect(auth.currentAccount()?.id).toBe('citizen-01');
    expect(auth.updateCurrentDisplayName('')).toBe(false);
    expect(auth.updateCurrentDisplayName('Alex Morgan')).toBe(false);
    expect(auth.currentAccount()?.id).toBe('citizen-01');
  });
});
