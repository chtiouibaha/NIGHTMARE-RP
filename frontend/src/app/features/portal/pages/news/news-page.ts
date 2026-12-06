import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { PublicArticle } from './public-article';

// Public news list (/news). Moved out of PortalPage; same API call, same template, same styles.
@Component({
  selector: 'nr-news-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './news-page.html',
  styleUrl: './news-page.scss'
})
export class NewsPage {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);

  readonly publicNews = signal<PublicArticle[]>([]);
  readonly newsState = signal<'loading' | 'ready' | 'error'>('loading');

  constructor() {
    this.http.get<{ articles: PublicArticle[] }>(`${API_URL}/news`).subscribe({
      next: response => { this.publicNews.set(response.articles); this.newsState.set('ready'); },
      error: () => this.newsState.set('error')
    });
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }
}
