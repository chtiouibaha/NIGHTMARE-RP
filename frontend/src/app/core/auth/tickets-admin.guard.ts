import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { API_URL } from '../config/api';

// The backend decides: only staff with Tickets:Manage get a success (the staff ticket queue).
export const ticketsAdminGuard: CanActivateFn = () => {
  const router = inject(Router);

  return inject(HttpClient)
    .get(`${API_URL}/tickets/manage`, { withCredentials: true })
    .pipe(
      map(() => true),
      catchError(() => of(router.createUrlTree(['/login'])))
    );
};
