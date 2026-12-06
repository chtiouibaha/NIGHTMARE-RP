import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { WhitelistPage } from './whitelist-page';

const user = (whitelistStatus: string) => ({ id: 'u1', username: 'alex', displayName: 'Alex', role: 'Citizen', accountStatus: 'active', whitelistStatus });
const answers = {
  characterName: 'Alex Morgan',
  age: 21,
  experience: 'I have played serious roleplay for three years.',
  scenario: 'I would stay in character, de-escalate the scene and report problems after it ends.',
  agree: true
};

describe('WhitelistPage', () => {
  let http: HttpTestingController;
  let modal: DemoModalService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: TranslocoService, useValue: { setActiveLang: () => undefined } }]
    });
    http = TestBed.inject(HttpTestingController);
    modal = TestBed.inject(DemoModalService);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  // The page itself sends nothing on creation; the shared SessionService asks GET /auth/me.
  const create = (status: string | null) => {
    const fixture = TestBed.createComponent(WhitelistPage);
    const me = http.expectOne(`${API_URL}/auth/me`);
    if (status) me.flush({ user: user(status) }); else me.flush({ message: 'Not logged in' }, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    return fixture;
  };
  const text = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.textContent ?? '';
  const submit = (fixture: { nativeElement: HTMLElement; detectChanges(): void }) => {
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };

  it('asks a visitor who is not logged in to log in, and shows no form', () => {
    const fixture = create(null);
    expect(text(fixture)).toContain('Log in to apply');
    expect(fixture.nativeElement.querySelector('a[href="/login"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.querySelector('.mini-status strong').textContent.trim()).toBe('Not logged in');
  });

  it('shows the pending and approved states instead of the form', () => {
    const pending = create('pending');
    expect(text(pending)).toContain('Your application is waiting for staff review.');
    expect(pending.nativeElement.querySelector('form')).toBeNull();
    expect(pending.nativeElement.querySelector('.mini-status strong').textContent.trim()).toBe('Pending review');
  });

  it('shows the approved state instead of the form', () => {
    const approved = create('approved');
    expect(text(approved)).toContain('You are whitelisted. Welcome to the city.');
    expect(approved.nativeElement.querySelector('form')).toBeNull();
  });

  it('does not send an invalid form and shows the field errors', () => {
    const fixture = create('not_applied');
    submit(fixture);
    http.expectNone(`${API_URL}/whitelist/applications`);
    expect(fixture.nativeElement.querySelectorAll('small.error').length).toBe(4);
  });

  it('posts the same answers once, ignores a second submit while sending, then resets and reloads the session', () => {
    const open = vi.spyOn(modal, 'open');
    const fixture = create('not_applied');
    fixture.componentInstance.whitelistForm.setValue(answers);
    submit(fixture);
    submit(fixture); // double submit while the first request is still pending
    const request = http.expectOne(`${API_URL}/whitelist/applications`);
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual(answers);
    expect(fixture.componentInstance.sendingApplication()).toBe(true);
    expect((fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(true);
    request.flush({ application: { id: 'a1' } }, { status: 201, statusText: 'Created' });
    http.expectOne(`${API_URL}/auth/me`).flush({ user: user('pending') });
    expect(fixture.componentInstance.sendingApplication()).toBe(false);
    expect(fixture.componentInstance.whitelistForm.getRawValue()).toEqual({ characterName: null, age: null, experience: null, scenario: null, agree: null });
    expect(open).toHaveBeenCalledWith({ title: 'Application submitted', message: 'Your application is waiting for staff review.', tone: 'success' });
  });

  for (const [status, message] of [
    [401, 'Please log in with Discord first.'],
    [409, 'You already have a pending or approved application.'],
    [400, 'Check your answers and their length.'],
    [500, 'Could not send the application.']
  ] as const) {
    it(`shows the error message for a ${status} response and allows another try`, () => {
      const open = vi.spyOn(modal, 'open');
      const fixture = create('not_applied');
      fixture.componentInstance.whitelistForm.setValue(answers);
      submit(fixture);
      http.expectOne(`${API_URL}/whitelist/applications`).flush({ message: 'x' }, { status, statusText: 'Error' });
      expect(open).toHaveBeenCalledWith({ title: 'Application not sent', message, tone: 'warning' });
      expect(fixture.componentInstance.sendingApplication()).toBe(false);
      expect(fixture.componentInstance.whitelistForm.getRawValue()).toEqual(answers);
    });
  }
});
