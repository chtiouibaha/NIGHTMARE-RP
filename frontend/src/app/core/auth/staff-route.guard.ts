import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AdminPageKey, DemoAuthService } from './demo-auth.service';

export const staffRouteGuard: CanActivateFn = route => {
  const auth = inject(DemoAuthService);
  const router = inject(Router);
  const page = route.data['page'] as AdminPageKey;

  return auth.canAccessAdminPage(page)
    ? true
    : router.createUrlTree(['/login']);
};

export const authenticatedRouteGuard: CanActivateFn = () => {
  const auth = inject(DemoAuthService);
  const router = inject(Router);
  return auth.isAuthenticated() ? true : router.createUrlTree(['/login']);
};
