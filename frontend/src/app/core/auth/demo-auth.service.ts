import { Injectable, computed, signal } from '@angular/core';

export type DemoRole = 'Owner' | 'Admin' | 'Supervisor' | 'Moderator' | 'Whitelisted Citizen' | 'Citizen';
export type AdminPageKey =
  | 'admin' | 'players' | 'applications' | 'bans' | 'roles' | 'shop-admin'
  | 'vehicles' | 'businesses' | 'houses' | 'orders' | 'announcements'
  | 'audit' | 'tickets' | 'integrations' | 'fivem' | 'analytics';

export interface DemoAccount {
  id: string;
  name: string;
  role: DemoRole;
  whitelist: boolean;
  discord: string;
  citizenId: string;
}

export type PermissionModule = 'Dashboard' | 'Players' | 'Whitelist Applications' | 'Bans' | 'Announcements' | 'News' | 'Shop' | 'Audit Logs' | 'Roles & Permissions' | 'Tickets' | 'FiveM Server' | 'Analytics' | 'Orders';
export type PermissionAction = 'View' | 'Create' | 'Edit' | 'Delete' | 'Approve' | 'Reject' | 'Publish' | 'Reply' | 'Assign' | 'Change Status' | 'Close' | 'Manage';
export type RolePermissionMap = Record<DemoRole, Partial<Record<PermissionModule, PermissionAction[]>>>;

export const PERMISSION_MODULES: PermissionModule[] = ['Dashboard', 'Players', 'Whitelist Applications', 'Bans', 'Announcements', 'News', 'Shop', 'Audit Logs', 'Roles & Permissions', 'Tickets', 'FiveM Server', 'Analytics', 'Orders'];
export const PERMISSION_ACTIONS: Record<PermissionModule, PermissionAction[]> = {
  Dashboard: ['View'],
  Players: ['View', 'Edit', 'Manage'],
  'Whitelist Applications': ['View', 'Approve', 'Reject', 'Manage'],
  Bans: ['View', 'Create', 'Edit', 'Delete', 'Approve', 'Reject', 'Manage'],
  Announcements: ['View', 'Create', 'Edit', 'Delete', 'Publish', 'Manage'],
  News: ['View', 'Create', 'Edit', 'Delete', 'Publish', 'Manage'],
  Shop: ['View', 'Create', 'Edit', 'Delete', 'Manage'],
  'Audit Logs': ['View'],
  'Roles & Permissions': ['View', 'Edit', 'Manage'],
  Tickets: ['View', 'Create', 'Reply', 'Assign', 'Change Status', 'Close', 'Manage'],
  'FiveM Server': ['View', 'Manage'],
  Analytics: ['View', 'Manage'],
  Orders: ['View', 'Create', 'Edit', 'Close', 'Manage']
};

const STORAGE_KEY = 'nightmare-rp.local-demo-token';
const ACCOUNT_KEY = 'nightmare-rp.local-demo-account';
const ROLE_PERMISSIONS_KEY = 'nightmare-rp.local-demo-role-permissions';

@Injectable({ providedIn: 'root' })
export class DemoAuthService {
  private readonly adminAccess: Record<AdminPageKey, DemoRole[]> = {
    admin: ['Owner', 'Admin', 'Supervisor', 'Moderator'],
    players: ['Owner', 'Admin', 'Supervisor', 'Moderator'],
    applications: ['Owner', 'Admin', 'Supervisor', 'Moderator'],
    bans: ['Owner', 'Admin', 'Supervisor', 'Moderator'],
    roles: ['Owner', 'Admin'],
    'shop-admin': ['Owner', 'Admin', 'Supervisor', 'Moderator'],
    vehicles: ['Owner', 'Admin'],
    businesses: ['Owner', 'Admin'],
    houses: ['Owner', 'Admin'],
    orders: ['Owner', 'Admin'],
    announcements: ['Owner', 'Admin', 'Supervisor', 'Moderator'],
    audit: ['Owner', 'Admin', 'Supervisor', 'Moderator'],
    tickets: ['Owner', 'Admin', 'Supervisor', 'Moderator'],
    integrations: ['Owner', 'Admin'],
    fivem: ['Owner', 'Admin', 'Supervisor', 'Moderator'],
    analytics: ['Owner', 'Admin', 'Supervisor', 'Moderator']
  };

  private readonly rolePermissionState = signal<RolePermissionMap>(this.restoreRolePermissions());
  readonly rolePermissions = this.rolePermissionState.asReadonly();

  readonly accounts: DemoAccount[] = [
    { id: 'owner-01', name: 'Nightmare Owner', role: 'Owner', whitelist: true, discord: 'owner#0001', citizenId: 'NR-0001' },
    { id: 'admin-01', name: 'Alex Morgan', role: 'Admin', whitelist: true, discord: 'alexm#2041', citizenId: 'NR-1001' },
    { id: 'supervisor-01', name: 'Jordan Blake', role: 'Supervisor', whitelist: true, discord: 'jblake#1180', citizenId: 'NR-1002' },
    { id: 'moderator-01', name: 'Taylor Reed', role: 'Moderator', whitelist: true, discord: 'treed#5301', citizenId: 'NR-1003' },
    { id: 'citizen-01', name: 'Sam Carter', role: 'Whitelisted Citizen', whitelist: true, discord: 'samc#8812', citizenId: 'NR-1042' },
    { id: 'citizen-02', name: 'Chris Walker', role: 'Whitelisted Citizen', whitelist: true, discord: 'cwalker#2088', citizenId: 'NR-1043' },
    { id: 'applicant-01', name: 'Morgan Hayes', role: 'Citizen', whitelist: false, discord: 'mhayes#1204', citizenId: 'NR-2001' },
    { id: 'applicant-02', name: 'Jamie Parker', role: 'Citizen', whitelist: false, discord: 'jparker#7720', citizenId: 'NR-2002' }
  ];

  readonly currentAccount = signal<DemoAccount | null>(this.restoreAccount());
  readonly token = signal<string | null>(this.readToken());
  readonly isAuthenticated = computed(() => !!this.currentAccount() && !!this.token());
  readonly isStaff = computed(() => ['Owner', 'Admin', 'Supervisor', 'Moderator'].includes(this.currentAccount()?.role ?? ''));

  canAccessAdminPage(page: AdminPageKey, account = this.currentAccount()): boolean {
    const module = this.pagePermissionModule(page);
    return !!account && !!this.token() && this.adminAccess[page].includes(account.role) && (account.role === 'Owner' || !module || this.hasPermission(module, 'View', account.role));
  }

  canManageNews(account = this.currentAccount()): boolean {
    return !!account && !!this.token() && this.hasPermission('News', 'Manage', account.role);
  }

  canManageShop(account = this.currentAccount()): boolean {
    return !!account && !!this.token() && this.hasPermission('Shop', 'Manage', account.role);
  }

  canManageApplications(account = this.currentAccount()): boolean {
    return !!account && !!this.token() && this.hasPermission('Whitelist Applications', 'Manage', account.role);
  }

  canManageBans(account = this.currentAccount()): boolean {
    return !!account && !!this.token() && this.hasPermission('Bans', 'Manage', account.role);
  }

  canManagePlayers(account = this.currentAccount()): boolean {
    return !!account && !!this.token() && this.hasPermission('Players', 'Edit', account.role);
  }

  canViewOwnTickets(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.hasPermission('Tickets', 'View', account.role); }
  canCreateOwnTickets(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.hasPermission('Tickets', 'Create', account.role); }
  canReplyToOwnTickets(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.hasPermission('Tickets', 'Reply', account.role); }
  canViewStaffTickets(account = this.currentAccount()): boolean { return this.canAccessAdminPage('tickets', account); }
  canReplyToStaffTickets(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.canViewStaffTickets(account) && this.hasPermission('Tickets', 'Reply', account.role); }
  canAssignTickets(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.canViewStaffTickets(account) && this.hasPermission('Tickets', 'Assign', account.role); }
  canChangeTicketStatus(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.canViewStaffTickets(account) && this.hasPermission('Tickets', 'Change Status', account.role); }
  canCloseTickets(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.hasPermission('Tickets', 'Close', account.role); }
  canViewOwnOrders(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.hasPermission('Orders', 'View', account.role); }
  canCreateOrders(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.hasPermission('Orders', 'Create', account.role); }
  canViewStaffOrders(account = this.currentAccount()): boolean { return this.canAccessAdminPage('orders', account); }
  canManageOrders(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.canViewStaffOrders(account) && this.hasPermission('Orders', 'Manage', account.role); }
  canChangeOrderStatus(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.canManageOrders(account) && this.hasPermission('Orders', 'Edit', account.role); }
  canCancelOrders(account = this.currentAccount()): boolean { return !!account && !!this.token() && this.canManageOrders(account) && this.hasPermission('Orders', 'Close', account.role); }

  canManageRolePermissions(account = this.currentAccount()): boolean {
    return !!account && !!this.token() && account.role === 'Owner' && this.hasPermission('Roles & Permissions', 'Manage', account.role);
  }

  getRolePermissions(role: DemoRole): Partial<Record<PermissionModule, PermissionAction[]>> {
    return role === 'Owner' ? this.defaultRolePermissions().Owner : this.rolePermissions()[role] ?? {};
  }

  updateRolePermissions(role: DemoRole, permissions: Partial<Record<PermissionModule, PermissionAction[]>>, account = this.currentAccount()): boolean {
    if (!this.canManageRolePermissions(account) || role === 'Owner' || !this.isValidPermissionMap(permissions)) return false;
    this.rolePermissionState.update(current => ({ ...current, [role]: this.clonePermissions(permissions) }));
    this.saveRolePermissions();
    return true;
  }

  canViewAuditTarget(targetType: string, account = this.currentAccount()): boolean {
    if (!account || !this.token()) return false;
    if (account.role === 'Owner') return true;
    const pageByTarget: Record<string, AdminPageKey> = {
      Player: 'players', Application: 'applications', Ban: 'bans', UnbanRequest: 'bans',
      NewsArticle: 'announcements', Announcement: 'announcements', Product: 'shop-admin', Role: 'roles',
      Ticket: 'tickets', Order: 'orders', Payment: 'orders'
    };
    const page = pageByTarget[targetType];
    return !!page && this.canAccessAdminPage(page, account);
  }

  updateLocalWhitelist(accountId: string, whitelist: boolean): void {
    const account = this.accounts.find(item => item.id === accountId);
    if (!account) return;
    account.whitelist = whitelist;
    if (this.currentAccount()?.id === accountId) this.currentAccount.set({ ...account });
  }

  updateCurrentDisplayName(name: string): boolean {
    const account = this.currentAccount();
    const normalized = name.trim();
    if (!account || !this.token() || normalized.length < 2 || normalized.length > 40) return false;
    const duplicate = this.accounts.some(item => item.id !== account.id && item.name.trim().toLowerCase() === normalized.toLowerCase());
    if (duplicate) return false;
    const updated = { ...account, name: normalized };
    const index = this.accounts.findIndex(item => item.id === account.id);
    if (index >= 0) this.accounts[index] = updated;
    this.currentAccount.set(updated);
    try { localStorage.setItem(ACCOUNT_KEY, JSON.stringify(updated)); } catch { /* local demo storage unavailable */ }
    return true;
  }

  private hasPermission(module: PermissionModule, action: PermissionAction, role: DemoRole): boolean {
    if (role === 'Owner') return true;
    return (this.rolePermissions()[role]?.[module] ?? []).includes(action);
  }

  private pagePermissionModule(page: AdminPageKey): PermissionModule | null {
    const map: Partial<Record<AdminPageKey, PermissionModule>> = {
      admin: 'Dashboard', players: 'Players', applications: 'Whitelist Applications', bans: 'Bans', roles: 'Roles & Permissions',
      'shop-admin': 'Shop', announcements: 'Announcements', audit: 'Audit Logs', tickets: 'Tickets', fivem: 'FiveM Server', analytics: 'Analytics', orders: 'Orders'
    };
    return map[page] ?? null;
  }

  private restoreRolePermissions(): RolePermissionMap {
    const fallback = this.defaultRolePermissions();
    if (typeof localStorage === 'undefined') return fallback;
    try {
      const parsed = JSON.parse(localStorage.getItem(ROLE_PERMISSIONS_KEY) ?? 'null') as Partial<RolePermissionMap> | null;
      if (!parsed || typeof parsed !== 'object') return fallback;
      return this.mergeRolePermissions(fallback, parsed);
    } catch {
      return fallback;
    }
  }

  private saveRolePermissions(): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem(ROLE_PERMISSIONS_KEY, JSON.stringify(this.rolePermissions()));
  }

  private defaultRolePermissions(): RolePermissionMap {
    const full = Object.fromEntries(PERMISSION_MODULES.map(module => [module, [...PERMISSION_ACTIONS[module]]])) as Partial<Record<PermissionModule, PermissionAction[]>>;
    return {
      Owner: full,
      Admin: { Dashboard: ['View'], Players: ['View'], 'Whitelist Applications': ['View'], Bans: ['View'], Announcements: ['View'], News: ['View'], Shop: ['View'], 'Audit Logs': ['View'], 'Roles & Permissions': ['View'] },
      Supervisor: { Dashboard: ['View'], Players: ['View', 'Edit', 'Manage'], 'Whitelist Applications': ['View', 'Approve', 'Reject', 'Manage'], Bans: ['View', 'Approve', 'Reject', 'Manage'], Announcements: ['View', 'Create', 'Edit', 'Delete', 'Publish', 'Manage'], News: ['View', 'Create', 'Edit', 'Delete', 'Publish', 'Manage'], Shop: ['View'], 'Audit Logs': ['View'] },
      Moderator: { Dashboard: ['View'], Players: ['View'], 'Whitelist Applications': ['View'], Bans: ['View'], Shop: ['View'], 'Audit Logs': ['View'] },
      'Whitelisted Citizen': { Tickets: ['View', 'Create', 'Reply', 'Close'], Orders: ['View', 'Create'] },
      Citizen: { Tickets: ['View', 'Create', 'Reply', 'Close'], Orders: ['View', 'Create'] }
    };
  }

  private mergeRolePermissions(fallback: RolePermissionMap, stored: Partial<RolePermissionMap>): RolePermissionMap {
    const result = { ...fallback } as RolePermissionMap;
    for (const role of Object.keys(fallback) as DemoRole[]) {
      if (role === 'Owner') continue;
      const candidate = stored[role];
      if (candidate && typeof candidate === 'object' && this.isValidPermissionMap(candidate)) result[role] = this.clonePermissions(candidate);
    }
    return result;
  }

  private clonePermissions(permissions: Partial<Record<PermissionModule, PermissionAction[]>>): Partial<Record<PermissionModule, PermissionAction[]>> {
    return Object.fromEntries(Object.entries(permissions).map(([module, actions]) => [module, [...(actions ?? [])]])) as Partial<Record<PermissionModule, PermissionAction[]>>;
  }

  private isValidPermissionMap(permissions: Partial<Record<PermissionModule, PermissionAction[]>>): boolean {
    return Object.entries(permissions).every(([module, actions]) => PERMISSION_MODULES.includes(module as PermissionModule) && Array.isArray(actions) && actions.every(action => PERMISSION_ACTIONS[module as PermissionModule].includes(action as PermissionAction)));
  }

  login(account: DemoAccount): string {
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: 'nightmare-rp-local-preview',
      sub: account.id,
      name: account.name,
      role: account.role,
      whitelist: account.whitelist,
      citizenId: account.citizenId,
      iat: now,
      exp: now + 60 * 60 * 8,
      demo: true
    };
    // This is deliberately an unsigned local preview token, not a secure/authentic JWT.
    const token = `${this.base64Url({ alg: 'none', typ: 'JWT' })}.${this.base64Url(payload)}.LOCAL_DEMO_ONLY`;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, token);
      localStorage.setItem(ACCOUNT_KEY, account.id);
    }
    this.token.set(token);
    this.currentAccount.set(account);
    return token;
  }

  logout(): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(ACCOUNT_KEY);
    }
    this.token.set(null);
    this.currentAccount.set(null);
  }

  private restoreAccount(): DemoAccount | null {
    if (typeof localStorage === 'undefined') return null;
    const stored = localStorage.getItem(ACCOUNT_KEY);
    if (!stored) return null;
    try {
      const parsed = JSON.parse(stored) as Partial<DemoAccount> | string;
      const id = typeof parsed === 'string' ? parsed : parsed.id;
      const account = this.accounts.find(item => item.id === id);
      if (!account) return null;
      const name = typeof parsed === 'object' && typeof parsed.name === 'string' ? parsed.name.trim() : '';
      return name.length >= 2 && name.length <= 40 ? { ...account, name } : account;
    } catch {
      return this.accounts.find(account => account.id === stored) ?? null;
    }
  }

  private readToken(): string | null {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(STORAGE_KEY);
  }

  private base64Url(value: object): string {
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(value))));
    return encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }
}
