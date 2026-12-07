import { AdminPageKey } from '../../../../core/auth/demo-auth.service';
import { REAL_ADMIN_PATHS } from '../../../../core/config/demo-mode';
import { ALL_ADMIN_LINKS, adminLinksFor } from './admin-links';

// The expected English and Arabic name of every link, written out by path.
const EXPECTED: Record<string, [string, string]> = {
  '/admin/players': ['Players', 'اللاعبون'],
  '/admin/applications': ['Whitelist', 'الوايت ليست'],
  '/admin/bans': ['Bans', 'الحظر'],
  '/admin/roles': ['Discord roles', 'أدوار ديسكورد'],
  '/admin/shop': ['Shop', 'المتجر'],
  '/admin/vehicles': ['Vehicles', 'المركبات'],
  '/admin/businesses': ['Businesses', 'الأعمال'],
  '/admin/houses': ['Houses', 'المنازل'],
  '/admin/announcements': ['Announcements', 'الإعلانات'],
  '/admin/audit': ['Audit logs', 'سجل النشاط'],
  '/admin/tickets': ['Support tickets', 'تذاكر الدعم'],
  '/admin/fivem': ['FiveM server', 'خادم FiveM'],
  '/admin/analytics': ['Analytics', 'التحليلات'],
  '/admin/integrations': ['Integrations', 'التكاملات']
};
const allowAll = () => true;
const allowNone = () => false;

describe('adminLinksFor', () => {
  it('production: real staff see only the real admin pages, each with its own English and Arabic name', () => {
    const links = adminLinksFor(false, true, allowNone);
    expect(links.map(link => link.path)).toEqual(['/admin/players', '/admin/applications', '/admin/bans', '/admin/shop', '/admin/announcements', '/admin/audit', '/admin/tickets']);
    for (const link of links) {
      expect(REAL_ADMIN_PATHS).toContain(link.path);
      expect([link.name, link.nameAr]).toEqual(EXPECTED[link.path]);
    }
  });

  it('production: someone who is not real staff sees no link, even if a demo role would allow it', () => {
    expect(adminLinksFor(false, false, allowAll)).toEqual([]);
  });

  it('development: real staff see every link in the original order', () => {
    expect(adminLinksFor(true, true, allowNone).map(link => link.path)).toEqual(Object.keys(EXPECTED));
  });

  it('development: a TEST LOGIN account sees only the pages its demo role allows', () => {
    const allowed: AdminPageKey[] = ['bans', 'tickets'];
    expect(adminLinksFor(true, false, key => allowed.includes(key)).map(link => link.path)).toEqual(['/admin/bans', '/admin/tickets']);
    expect(adminLinksFor(true, false, allowNone)).toEqual([]);
  });

  it('gives every link its own name: the names match the path and no two links share a path or a name', () => {
    for (const link of ALL_ADMIN_LINKS) expect([link.name, link.nameAr]).toEqual(EXPECTED[link.path]);
    for (const field of ['path', 'name', 'nameAr'] as const) {
      const values = ALL_ADMIN_LINKS.map(link => link[field]);
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it('keeps each link name with its link whatever is filtered out', () => {
    // Any subset of links: each kept link still has its own names (the old template picked the Arabic name by position).
    for (let skip = 0; skip < ALL_ADMIN_LINKS.length; skip++) {
      const kept = adminLinksFor(true, false, key => key !== ALL_ADMIN_LINKS[skip].key);
      for (const link of kept) expect([link.name, link.nameAr]).toEqual(EXPECTED[link.path]);
    }
  });
});
