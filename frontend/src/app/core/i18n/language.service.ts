import { Injectable, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

export type AppLanguage = 'en' | 'ar';

@Injectable({
  providedIn: 'root'
})
export class LanguageService {
  private readonly transloco = inject(TranslocoService);

  readonly currentLanguage = signal<AppLanguage>('en');

  constructor() {
    const savedLanguage = this.getSavedLanguage();
    this.setLanguage(savedLanguage);
  }

  setLanguage(language: AppLanguage): void {
    this.currentLanguage.set(language);
    this.transloco.setActiveLang(language);

    document.documentElement.lang = language;
    document.documentElement.dir =
      language === 'ar' ? 'rtl' : 'ltr';

    try {
      localStorage.setItem('nr-language', language);
    } catch {
      // Continue if browser storage is unavailable.
    }
  }

  toggleLanguage(): void {
    const nextLanguage =
      this.currentLanguage() === 'en' ? 'ar' : 'en';

    this.setLanguage(nextLanguage);
  }

  // Picks the English or the Arabic text for the current language. Numbers become strings.
  tr(en: string | number, ar: string | number): string {
    return String(this.currentLanguage() === 'ar' ? ar : en);
  }

  private getSavedLanguage(): AppLanguage {
    try {
      const saved = localStorage.getItem('nr-language');
      return saved === 'ar' ? 'ar' : 'en';
    } catch {
      return 'en';
    }
  }
}
