import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { PublicArticle } from './public-article';

// One public news article (/news/:slug). Moved out of PortalPage; same API call, same template, same styles.
@Component({
  selector: 'nr-news-detail-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './news-detail-page.html',
  styleUrl: './news-detail-page.scss'
})
export class NewsDetailPage {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly language = inject(LanguageService);

  readonly publicArticle = signal<PublicArticle | null>(null);
  readonly newsState = signal<'loading' | 'ready' | 'error'>('loading');

  constructor() {
    const slug = this.route.snapshot.paramMap.get('slug') || '';
    this.http.get<{ article: PublicArticle }>(`${API_URL}/news/article/${encodeURIComponent(slug)}`).subscribe({
      next: response => { this.publicArticle.set(response.article); this.newsState.set('ready'); },
      error: () => this.newsState.set('error')
    });
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }
}
