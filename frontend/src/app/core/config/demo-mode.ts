import { isDevMode } from '@angular/core';

// Demo pages (TEST LOGIN and the sample-data admin pages) only exist in
// development. Production builds (ng build) turn this off automatically.
export const DEMO_MODE = isDevMode();

// Admin pages that are connected to the real backend.
// This list also hides the "DEMO ADMIN AREA" badge on those pages.
export const REAL_ADMIN_PATHS = ['/admin', '/admin/players', '/admin/applications', '/admin/bans', '/admin/announcements', '/admin/audit', '/admin/shop', '/admin/tickets'];

// True when a URL path (query string, hash and trailing slash ignored) is a real admin page.
export function isRealAdminPath(path: string): boolean {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  return REAL_ADMIN_PATHS.includes(clean);
}
