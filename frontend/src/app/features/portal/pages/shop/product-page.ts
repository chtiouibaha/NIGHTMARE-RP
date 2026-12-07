import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LanguageService } from '../../../../core/i18n/language.service';
import { CartService } from '../../../../core/shop/cart.service';
import { formatPrice } from '../../../../core/shop/money';
import { PublicShopService, safeHttpsUrl } from '../../../../core/shop/public-shop.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { addProductToCart, productImageFailed } from './shop-actions';

// One public product (/shop/product/:slug). Moved out of PortalPage; same API call, same template, same styles.
@Component({
  selector: 'nr-product-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './product-page.html',
  styleUrl: './product-page.scss'
})
export class ProductPage {
  private readonly route = inject(ActivatedRoute);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);
  readonly publicShop = inject(PublicShopService);
  readonly cart = inject(CartService);
  readonly formatPrice = formatPrice;
  readonly safeHttps = safeHttpsUrl;
  readonly slug = signal(this.route.snapshot.paramMap.get('slug') || '');

  constructor() {
    // Runs on the first visit and every time only the slug changes (product to product).
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(params => { this.slug.set(params.get('slug') || ''); this.publicShop.loadProduct(this.slug()); });
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  addToCart(slug: string): void { addProductToCart(slug, this.cart, this.modal, (en, ar) => this.tr(en, ar)); }

  productImageFailed(event: Event): void { productImageFailed(event); }
}
