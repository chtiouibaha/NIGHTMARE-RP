import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../../../core/i18n/language.service';
import { CartService } from '../../../../core/shop/cart.service';
import { formatPrice } from '../../../../core/shop/money';
import { PublicShopService, safeHttpsUrl } from '../../../../core/shop/public-shop.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { addProductToCart, productImageFailed } from './shop-actions';

// Public store (/shop). Moved out of PortalPage; same API call (GET /shop/products), same template, same styles.
@Component({
  selector: 'nr-shop-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './shop-page.html',
  styleUrl: './shop-page.scss'
})
export class ShopPage {
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);
  // Public shop pages read the real API (see core/shop/public-shop.service.ts).
  readonly publicShop = inject(PublicShopService);
  // Real cart: only { slug, quantity } in the browser; prices always come from the API.
  readonly cart = inject(CartService);
  readonly formatPrice = formatPrice;
  readonly safeHttps = safeHttpsUrl;

  constructor() {
    // The cart drops products that no longer exist, only after a successful list (as before).
    this.publicShop.loadProducts(products => this.cart.keepOnly(products.map(item => item.slug)));
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  addToCart(slug: string): void { addProductToCart(slug, this.cart, this.modal, (en, ar) => this.tr(en, ar)); }

  productImageFailed(event: Event): void { productImageFailed(event); }
}
