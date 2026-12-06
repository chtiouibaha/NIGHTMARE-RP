import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { API_URL } from '../config/api';

// The backend decides: only roles with Shop:View get a success.
export const shopGuard: CanActivateFn = () => {
  const router = inject(Router);

  return inject(HttpClient)
    .get(`${API_URL}/shop/manage`, { withCredentials: true })
    .pipe(
      map(() => true),
      catchError(() => of(router.createUrlTree(['/login'])))
    );
};
