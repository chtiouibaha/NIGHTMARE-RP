import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { DEMO_MODE } from '../config/demo-mode';
import { AdminPageKey, DemoAuthService } from './demo-auth.service';

export const staffRouteGuard: CanActivateFn = route => {
  const auth = inject(DemoAuthService);
  const router = inject(Router);
  const page = route.data['page'] as AdminPageKey;

  // Demo-only pages are closed in production.
  if (!DEMO_MODE) return router.createUrlTree(['/']);

  return auth.canAccessAdminPage(page)
    ? true
    : router.createUrlTree(['/login']);
};

export const authenticatedRouteGuard: CanActivateFn = () => {
  const auth = inject(DemoAuthService);
  const router = inject(Router);
  if (!DEMO_MODE) return router.createUrlTree(['/']);
  return auth.isAuthenticated() ? true : router.createUrlTree(['/login']);
};
