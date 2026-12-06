import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { API_URL } from '../config/api';

// A product as the public API returns it (price in cents).
export interface PublicProduct {
  slug: string;
  name: string;
  category: string;
  description: string;
  price: number;
  currency: string;
  badge: string;
  image: string;
  buyUrl: string;
}

export type ShopListState = 'loading' | 'ready' | 'error';
export type ShopProductState = 'loading' | 'ready' | 'not-found' | 'error';

// Returns the link only if it is https, otherwise "" (shown as a placeholder / no link).
export function safeHttpsUrl(url: string | null | undefined): string {
  const value = (url ?? '').trim();
  return value.toLowerCase().startsWith('https://') ? value : '';
}

// An item can be bought only if its link is a real https URL with a host name.
// http, javascript:, empty or a bare "https://" are not purchasable.
export function isPurchasable(buyUrl: string | null | undefined): boolean {
  const value = safeHttpsUrl(buyUrl);
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.length > 0;
  } catch {
    return false;
  }
}

// Public catalogue and product page, read from the real API (no login needed).
@Injectable({ providedIn: 'root' })
export class PublicShopService {
  private readonly http = inject(HttpClient);

  readonly products = signal<PublicProduct[]>([]);
  readonly listState = signal<ShopListState>('loading');
  readonly product = signal<PublicProduct | null>(null);
  readonly productState = signal<ShopProductState>('loading');

  private listRequest?: Subscription;
  private productRequest?: Subscription;
  private currentSlug = '';

  // onLoaded runs ONLY after a successful answer to the latest request:
  // never while loading, never on an error, never for a cancelled request.
  loadProducts(onLoaded?: (products: PublicProduct[]) => void): void {
    this.listRequest?.unsubscribe();
    this.listState.set('loading');
    this.listRequest = this.http
      .get<{ products: PublicProduct[] }>(`${API_URL}/shop/products`)
      .subscribe({
        next: response => {
          this.products.set(response.products);
          this.listState.set('ready');
          onLoaded?.(response.products);
        },
        error: () => this.listState.set('error')
      });
  }

  // A slow answer for an old slug can never replace a newer one:
  // 1) the previous request is cancelled, 2) each answer is checked against the current slug.
  loadProduct(slug: string): void {
    this.productRequest?.unsubscribe();
    this.currentSlug = slug;
    this.product.set(null);
    this.productState.set('loading');

    this.productRequest = this.http
      .get<{ product: PublicProduct }>(`${API_URL}/shop/products/${encodeURIComponent(slug)}`)
      .subscribe({
        next: response => {
          if (slug !== this.currentSlug) return;
          this.product.set(response.product);
          this.productState.set('ready');
        },
        error: (error: HttpErrorResponse) => {
          if (slug !== this.currentSlug) return;
          this.productState.set(error.status === 404 ? 'not-found' : 'error');
        }
      });
  }
}
