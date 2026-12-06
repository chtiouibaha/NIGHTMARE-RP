import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { API_URL } from '../../../../core/config/api';
import { NewsPage } from './news-page';
import { NewsDetailPage } from './news-detail-page';

const article = { slug: 'patch-notes', title: 'Patch notes', summary: 'What changed.', content: 'Full text.', category: 'update', coverImage: '', publishedAt: '2026-12-06T10:00:00.000Z', author: 'Staff' };

describe('news pages', () => {
  // Injected inside each test, so a test can still set the route first.
  const http = () => TestBed.inject(HttpTestingController);

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: TranslocoService, useValue: { setActiveLang: () => undefined } }
      ]
    });
  });

  afterEach(() => {
    http().verify();
    localStorage.clear();
  });

  describe('NewsPage', () => {
    it('sends GET /news on creation and shows the articles', () => {
      const fixture = TestBed.createComponent(NewsPage);
      const request = http().expectOne(`${API_URL}/news`);
      expect(request.request.method).toBe('GET');
      request.flush({ articles: [article] });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.news-card h2').textContent).toBe('Patch notes');
    });

    it('shows the error state when the request fails', () => {
      const fixture = TestBed.createComponent(NewsPage);
      http().expectOne(`${API_URL}/news`).flush({}, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.empty-state h2').textContent).toBe('News could not be loaded');
    });
  });

  describe('NewsDetailPage', () => {
    const withSlug = (slug: string) => TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { paramMap: convertToParamMap({ slug }) } } });

    it('sends GET /news/article/:slug on creation and shows the article', () => {
      withSlug('patch notes/1');
      const fixture = TestBed.createComponent(NewsDetailPage);
      const request = http().expectOne(`${API_URL}/news/article/patch%20notes%2F1`);
      expect(request.request.method).toBe('GET');
      request.flush({ article });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.article-panel h2').textContent).toBe('Patch notes');
    });

    it('shows the error state when the article is not found', () => {
      withSlug('missing');
      const fixture = TestBed.createComponent(NewsDetailPage);
      http().expectOne(`${API_URL}/news/article/missing`).flush({ message: 'Not found' }, { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.article-panel h2').textContent).toBe('Article not found');
    });
  });
});
