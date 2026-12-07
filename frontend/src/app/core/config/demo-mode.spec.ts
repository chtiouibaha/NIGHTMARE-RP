import { isRealAdminPath, REAL_ADMIN_PATHS } from './demo-mode';

describe('isRealAdminPath', () => {
  it('accepts every path listed in REAL_ADMIN_PATHS', () => {
    for (const path of REAL_ADMIN_PATHS) expect(isRealAdminPath(path)).toBe(true);
  });

  it('ignores the query string, the hash and a trailing slash', () => {
    expect(isRealAdminPath('/admin/audit?page=2')).toBe(true);
    expect(isRealAdminPath('/admin/bans#top')).toBe(true);
    expect(isRealAdminPath('/admin/bans/')).toBe(true);
  });

  it('rejects demo pages and the player tickets page (not an admin path)', () => {
    expect(isRealAdminPath('/admin/vehicles')).toBe(false);
    expect(isRealAdminPath('/tickets')).toBe(false);
  });

  it('treats the staff ticket queue as a real admin page (T-d)', () => {
    expect(isRealAdminPath('/admin/tickets')).toBe(true);
  });
});
