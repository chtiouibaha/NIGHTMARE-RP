import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { LanguageService } from './language.service';

describe('LanguageService.tr', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [{ provide: TranslocoService, useValue: { setActiveLang: () => undefined } }] });
  });
  afterEach(() => {
    localStorage.clear();
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = 'en';
  });

  it('returns the English text by default and the Arabic text after switching', () => {
    const language = TestBed.inject(LanguageService);
    expect(language.tr('Hello', 'مرحبا')).toBe('Hello');
    language.setLanguage('ar');
    expect(language.tr('Hello', 'مرحبا')).toBe('مرحبا');
  });

  it('turns numbers into strings, like PortalPage.tr did', () => {
    const language = TestBed.inject(LanguageService);
    expect(language.tr(3, 4)).toBe('3');
  });
});
