import { HttpErrorResponse } from '@angular/common/http';
import { WritableSignal } from '@angular/core';
import { Observable, finalize } from 'rxjs';

// Sends a write request (POST, PATCH, DELETE) only when the page has no other write in flight.
// While the request runs, `sending` is true, so a second click sends nothing. It goes back to false
// when the request ends, after success or error, so the user can try again.
export function sendOnce<T>(
  sending: WritableSignal<boolean>,
  request: () => Observable<T>,
  handlers: { next: (response: T) => void; error: (error: HttpErrorResponse) => void }
): void {
  if (sending()) return;
  sending.set(true);
  request().pipe(finalize(() => sending.set(false))).subscribe(handlers);
}
