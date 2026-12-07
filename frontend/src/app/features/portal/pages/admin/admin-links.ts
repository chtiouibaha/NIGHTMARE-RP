import { AdminPageKey } from '../../../../core/auth/demo-auth.service';
import { REAL_ADMIN_PATHS } from '../../../../core/config/demo-mode';

// One admin dashboard link. The Arabic name sits next to the English one, so a link can never
// show another link's name, whatever links are filtered out.
export interface AdminLink {
  path: string;
  name: string;
  nameAr: string;
  description: string;
  icon: string;
  key: AdminPageKey;
}

export const ALL_ADMIN_LINKS: readonly AdminLink[] = [
  { path: '/admin/players', name: 'Players', nameAr: 'اللاعبون', description: 'Manage citizen accounts', icon: 'users', key: 'players' },
  { path: '/admin/applications', name: 'Whitelist', nameAr: 'الوايت ليست', description: 'Review applications', icon: 'clipboard-check', key: 'applications' },
  { path: '/admin/bans', name: 'Bans', nameAr: 'الحظر', description: 'Moderation records', icon: 'shield', key: 'bans' },
  { path: '/admin/roles', name: 'Discord roles', nameAr: 'أدوار ديسكورد', description: 'Role mappings', icon: 'users-round', key: 'roles' },
  { path: '/admin/shop', name: 'Shop', nameAr: 'المتجر', description: 'Products and catalogue', icon: 'shopping-bag', key: 'shop-admin' },
  { path: '/admin/vehicles', name: 'Vehicles', nameAr: 'المركبات', description: 'Vehicle catalogue', icon: 'car-front', key: 'vehicles' },
  { path: '/admin/businesses', name: 'Businesses', nameAr: 'الأعمال', description: 'Business directory', icon: 'store', key: 'businesses' },
  { path: '/admin/houses', name: 'Houses', nameAr: 'المنازل', description: 'Property records', icon: 'house', key: 'houses' },
  { path: '/admin/announcements', name: 'Announcements', nameAr: 'الإعلانات', description: 'Community updates', icon: 'megaphone', key: 'announcements' },
  { path: '/admin/audit', name: 'Audit logs', nameAr: 'سجل النشاط', description: 'Administrative activity', icon: 'history', key: 'audit' },
  { path: '/admin/tickets', name: 'Support tickets', nameAr: 'تذاكر الدعم', description: 'Player support conversations', icon: 'ticket', key: 'tickets' },
  { path: '/admin/fivem', name: 'FiveM server', nameAr: 'خادم FiveM', description: 'Demo server management', icon: 'server', key: 'fivem' },
  { path: '/admin/analytics', name: 'Analytics', nameAr: 'التحليلات', description: 'Reports and insights', icon: 'chart', key: 'analytics' },
  { path: '/admin/integrations', name: 'Integrations', nameAr: 'التكاملات', description: 'Service connection status', icon: 'plug', key: 'integrations' }
];

// Which links the dashboard shows. This is only a menu: the backend and the route guards still decide access.
// Production (demoMode false): real staff see only the pages connected to the real backend; anyone else sees none.
// Development: real staff see every link; a TEST LOGIN account sees the pages its demo role allows.
export function adminLinksFor(demoMode: boolean, realStaff: boolean, canAccessDemoPage: (key: AdminPageKey) => boolean): AdminLink[] {
  if (!demoMode) return realStaff ? ALL_ADMIN_LINKS.filter(link => REAL_ADMIN_PATHS.includes(link.path)) : [];
  return ALL_ADMIN_LINKS.filter(link => realStaff || canAccessDemoPage(link.key));
}
