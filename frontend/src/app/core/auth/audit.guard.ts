import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { API_URL } from '../config/api';

// The backend decides: only roles with Audit Logs:View get a success.
export const auditGuard: CanActivateFn = () => {
  const router = inject(Router);

  return inject(HttpClient)
    .get(`${API_URL}/audit-logs`, { withCredentials: true })
    .pipe(
      map(() => true),
      catchError(() => of(router.createUrlTree(['/login'])))
    );
};
