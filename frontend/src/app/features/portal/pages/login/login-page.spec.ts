import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { DEMO_MODE } from '../../../../core/config/demo-mode';
import { LanguageService } from '../../../../core/i18n/language.service';
import { LoginPage } from './login-page';

describe('LoginPage', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'login', component: LoginPage }]), { provide: TranslocoService, useValue: { setActiveLang: () => undefined } }] });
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

  describe('real login errors (/login?auth=<result> from the backend)', () => {
    const open = async (url: string) => {
      const harness = await RouterTestingHarness.create();
      const page = await harness.navigateByUrl(url, LoginPage);
      harness.detectChanges();
      return { harness, page, element: harness.routeNativeElement as HTMLElement };
    };
    const alertText = (element: HTMLElement) => element.querySelector('[role="alert"]')?.textContent ?? null;

    const cases: [string, string][] = [
      ['discord_denied', 'You cancelled the Discord login.'],
      ['discord_failed', 'Discord login failed. Please try again.'],
      ['invalid_state', 'Your login link expired. Please start again.'],
      ['invalid_issuer', 'Your login link expired. Please start again.'],
      ['account_inactive', 'This account cannot log in. Contact staff if you think this is a mistake.'],
      ['too_many_attempts', 'Too many attempts. Wait a few minutes and try again.']
    ];
    for (const [result, message] of cases) {
      it(`shows the message for ${result} and removes ?auth= from the address bar`, async () => {
        const { element } = await open(`/login?auth=${result}`);
        expect(alertText(element)).toBe(message);
        expect(TestBed.inject(Router).url).toBe('/login');
      });
    }

    for (const value of ['success', 'constructor', '__proto__', '<img src=x onerror=alert(1)>']) {
      it(`shows the general message for the unknown value ${JSON.stringify(value)}, never the raw value`, async () => {
        const { element } = await open(`/login?auth=${encodeURIComponent(value)}`);
        expect(alertText(element)).toBe('Login failed, please try again.');
        expect(element.innerHTML).not.toContain('onerror');
        expect(element.querySelector('img')).toBeNull();
        expect(TestBed.inject(Router).url).toBe('/login');
      });
    }

    it('keeps other query parameters when it removes auth', async () => {
      await open('/login?auth=discord_denied&lang=ar');
      expect(TestBed.inject(Router).url).toBe('/login?lang=ar');
    });

    it('shows nothing and does not change the address without ?auth=', async () => {
      const { element } = await open('/login');
      expect(alertText(element)).toBeNull();
      expect(TestBed.inject(Router).url).toBe('/login');
    });

    it('shows the message in Arabic', async () => {
      TestBed.inject(LanguageService).setLanguage('ar');
      const { element } = await open('/login?auth=account_inactive');
      expect(alertText(element)).toBe('لا يمكن لهذا الحساب تسجيل الدخول. تواصل مع الإدارة إذا كنت تعتقد أن هذا خطأ.');
    });
  });

  it('shows the TEST LOGIN hint only in development, where the switcher exists', () => {
    const dev = TestBed.createComponent(LoginPage);
    dev.detectChanges();
    expect(dev.nativeElement.querySelector('.fine-print').textContent).toContain('TEST LOGIN');
  });

  it('shows no TEST LOGIN hint and no demo wording in production, in English or Arabic', () => {
    for (const language of ['en', 'ar'] as const) {
      TestBed.inject(LanguageService).setLanguage(language);
      const fixture = TestBed.createComponent(LoginPage);
      (fixture.componentInstance as { demoMode: boolean }).demoMode = false;
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.fine-print')).toBeNull();
      expect(fixture.nativeElement.textContent).not.toMatch(/demo|local|sample|test login|تجريب|محلي/i);
    }
  });
});
