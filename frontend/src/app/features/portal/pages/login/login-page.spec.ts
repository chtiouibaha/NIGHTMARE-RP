import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { LoginPage } from './login-page';

describe('LoginPage', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [{ provide: TranslocoService, useValue: { setActiveLang: () => undefined } }] });
  });
  afterEach(() => localStorage.clear());

  it('links to the backend Discord login, unchanged', () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    expect(fixture.componentInstance.discordLoginUrl).toBe(`${API_URL}/auth/discord`);
    const link = fixture.nativeElement.querySelector('a.btn-primary') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(`${API_URL}/auth/discord`);
    expect(link.textContent).toBe('Continue with Discord');
  });

  it('starts with no auth state message', () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    expect(fixture.componentInstance.authState()).toBe('idle');
    expect(fixture.nativeElement.querySelector('.auth-state')).toBeNull();
  });

  it('shows the matching message for each preview state button', () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    const buttons = [...fixture.nativeElement.querySelectorAll('.auth-preview-controls button')] as HTMLButtonElement[];
    const expected: [string, string, string][] = [
      ['Loading', 'auth-state', 'Checking Discord connection… (preview)'],
      ['Error', 'auth-state error-state', 'Unable to connect to Discord. OAuth2 is not configured.'],
      ['Access denied', 'auth-state error-state', 'Access denied. This is a demonstration state only.'],
      ['Not a member', 'auth-state warn-state', 'Guild membership could not be verified because Discord is not connected.']
    ];
    expect(buttons.map(button => button.textContent)).toEqual(expected.map(([label]) => label));
    expected.forEach(([, className, message], index) => {
      buttons[index].click();
      fixture.detectChanges();
      const states = fixture.nativeElement.querySelectorAll('.auth-state');
      expect(states.length).toBe(1);
      expect(states[0].className).toBe(className);
      expect(states[0].textContent).toBe(message);
    });
  });
});
