import { isDevMode } from '@angular/core';

// Demo pages (TEST LOGIN and the sample-data admin pages) only exist in
// development. Production builds (ng build) turn this off automatically.
export const DEMO_MODE = isDevMode();

// Admin pages that are connected to the real backend.
export const REAL_ADMIN_PATHS = ['/admin/players', '/admin/applications', '/admin/bans', '/admin/announcements'];
