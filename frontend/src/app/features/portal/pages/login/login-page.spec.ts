import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { DEMO_MODE } from '../../../../core/config/demo-mode';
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

  it('shows the four preview buttons in development (DEMO_MODE is on in every test run)', () => {
    expect(DEMO_MODE).toBe(true);
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    expect(fixture.componentInstance.demoMode).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('.auth-preview-controls button').length).toBe(4);
  });

  it('never shows the preview buttons or their messages when DEMO_MODE is off (production build)', () => {
    const fixture = TestBed.createComponent(LoginPage);
    // Tests always run in development mode, so the production value is set on the component before the first render.
    (fixture.componentInstance as { demoMode: boolean }).demoMode = false;
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.auth-preview-controls')).toBeNull();
    expect(element.querySelectorAll('button').length).toBe(0);
    for (const text of ['Preview interface states', 'Access denied', 'Not a member']) expect(element.textContent).not.toContain(text);
    expect(element.querySelector('.auth-state')).toBeNull();
    // The real Discord login link is still there.
    expect(element.querySelector('a.btn-primary')!.getAttribute('href')).toBe(`${API_URL}/auth/discord`);
  });
});
