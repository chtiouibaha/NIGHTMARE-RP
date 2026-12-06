import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

// The backend decides: only roles allowed to view applications get a success.
export const applicationsGuard: CanActivateFn = () => {
  const router = inject(Router);

  return inject(HttpClient)
    .get('http://localhost:5000/api/whitelist/applications', { withCredentials: true })
    .pipe(
      map(() => true),
      catchError(() => of(router.createUrlTree(['/login'])))
    );
};