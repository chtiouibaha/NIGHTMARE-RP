import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../../../core/i18n/language.service';
import { CartService, priceCart } from '../../../../core/shop/cart.service';
import { formatPrice } from '../../../../core/shop/money';
import { PublicShopService, isPurchasable, safeHttpsUrl } from '../../../../core/shop/public-shop.service';

// Checkout: one external buy link per item, no payment on this site (/checkout). Moved out of PortalPage; same API call (GET /shop/products), same template, same styles.
@Component({
  selector: 'nr-checkout-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './checkout-page.html',
  styleUrl: './checkout-page.scss'
})
export class CheckoutPage {
  private readonly language = inject(LanguageService);

  // Public shop pages read the real API (see core/shop/public-shop.service.ts).
  readonly publicShop = inject(PublicShopService);
  readonly formatPrice = formatPrice;
  readonly safeHttps = safeHttpsUrl;
  readonly isPurchasable = isPurchasable;
  // Real cart: only { slug, quantity } in the browser; prices always come from the API.
  readonly cart = inject(CartService);
  readonly pricedCart = computed(() => priceCart(this.cart.lines(), this.publicShop.products()));
  // How many lines the last successful load removed (deleted or hidden products).
  readonly cartRemovedCount = signal(0);

  constructor() {
    this.loadCartProducts();
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  // The cart is cleaned up ONLY after a successful product list; never while loading or on an error.
  loadCartProducts(): void {
    this.cartRemovedCount.set(0);
    this.publicShop.loadProducts(products => this.cartRemovedCount.set(this.cart.keepOnly(products.map(item => item.slug))));
  }
}
