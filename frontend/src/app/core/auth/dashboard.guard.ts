import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { API_URL } from '../config/api';

// The backend decides: only roles with Dashboard:View get a success.
export const dashboardGuard: CanActivateFn = () => {
  const router = inject(Router);

  return inject(HttpClient)
    .get(`${API_URL}/dashboard/stats`, { withCredentials: true })
    .pipe(
      map(() => true),
      catchError(() => of(router.createUrlTree(['/login'])))
    );
};
