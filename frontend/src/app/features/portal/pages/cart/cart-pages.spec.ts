import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { CartService } from '../../../../core/shop/cart.service';
import { PublicProduct } from '../../../../core/shop/public-shop.service';
import { CartPage } from './cart-page';
import { CheckoutPage } from './checkout-page';

// Prices in integer cents, as the API sends them.
const vip: PublicProduct = { slug: 'vip', name: 'VIP pass', category: 'Membership', description: 'Priority queue.', price: 1499, currency: 'USD', badge: '', image: '', buyUrl: 'https://store.example.com/vip' };
const car: PublicProduct = { slug: 'car', name: 'Sports car', category: 'Vehicle', description: 'Fast.', price: 2501, currency: 'USD', badge: '', image: '', buyUrl: 'http://store.example.com/car' };
const LIST = `${API_URL}/shop/products`;

describe('cart pages', () => {
  let http: HttpTestingController;
  let cart: CartService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: TranslocoService, useValue: { setActiveLang: () => undefined } }]
    });
    http = TestBed.inject(HttpTestingController);
    cart = TestBed.inject(CartService);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  // Both pages send the same public GET /shop/products (no credentials) when they open.
  const loadWith = <T>(component: Type<T>, response: { products: PublicProduct[] } | 'error'): ComponentFixture<T> => {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    const request = http.expectOne(LIST);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(false);
    if (response === 'error') request.flush({ message: 'Down' }, { status: 500, statusText: 'Server Error' });
    else request.flush(response);
    fixture.detectChanges();
    return fixture;
  };
  const text = (fixture: ComponentFixture<unknown>) => (fixture.nativeElement as HTMLElement).textContent ?? '';

  describe('CartPage', () => {
    it('shows the empty cart (and still asks for the products, as before)', () => {
      const fixture = loadWith(CartPage, { products: [vip] });
      expect(text(fixture)).toContain('Your cart is empty');
    });

    it('prices the lines from the API in whole cents, and removes products that no longer exist after a successful load', () => {
      cart.add('vip');
      cart.add('vip');
      cart.add('car');
      cart.add('deleted-product');
      const fixture = loadWith(CartPage, { products: [vip, car] });
      const page = fixture.componentInstance;
      expect(page.pricedCart().rows.map(row => [row.slug, row.quantity, row.lineTotal])).toEqual([['vip', 2, 2998], ['car', 1, 2501]]);
      expect(page.pricedCart().total).toBe(5499);
      expect(page.cartRemovedCount()).toBe(1);
      expect(cart.lines().map(line => line.slug)).toEqual(['vip', 'car']);
      expect(text(fixture)).toContain('Some items are no longer available and were removed from your cart.');
      expect(text(fixture)).toContain('$29.98');
      expect(text(fixture)).toContain('$54.99');
    });

    it('keeps the cart on an error, and Retry sends the same request again', () => {
      cart.add('vip');
      cart.add('deleted-product');
      const fixture = loadWith(CartPage, 'error');
      expect(text(fixture)).toContain('Could not load prices');
      expect(cart.lines().length).toBe(2);
      (fixture.nativeElement.querySelector('.empty-state button') as HTMLButtonElement).click();
      http.expectOne(LIST).flush({ products: [vip] });
      fixture.detectChanges();
      expect(cart.lines().map(line => line.slug)).toEqual(['vip']);
      expect(fixture.componentInstance.cartRemovedCount()).toBe(1);
    });

    it('changes the quantity and removes a line with the buttons', () => {
      cart.add('vip');
      const fixture = loadWith(CartPage, { products: [vip] });
      const buttons = () => [...fixture.nativeElement.querySelectorAll('.quantity button')] as HTMLButtonElement[];
      buttons()[1].click();
      fixture.detectChanges();
      expect(cart.lines()).toEqual([{ slug: 'vip', quantity: 2 }]);
      buttons()[0].click();
      fixture.detectChanges();
      expect(cart.lines()).toEqual([{ slug: 'vip', quantity: 1 }]);
      cart.setQuantity('vip', 10);
      fixture.detectChanges();
      expect(buttons()[1].disabled).toBe(true);
      (fixture.nativeElement.querySelector('.remove-button') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(cart.lines()).toEqual([]);
      expect(text(fixture)).toContain('Your cart is empty');
    });
  });

  describe('CheckoutPage', () => {
    it('shows one https buy link per purchasable item, the quantity note, and the total; sends nothing to our server', () => {
      cart.add('vip');
      cart.add('vip');
      cart.add('car');
      const fixture = loadWith(CheckoutPage, { products: [vip, car] });
      const links = [...fixture.nativeElement.querySelectorAll('a[target="_blank"]')] as HTMLAnchorElement[];
      expect(links.map(link => link.getAttribute('href'))).toEqual(['https://store.example.com/vip']);
      expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
      expect(text(fixture)).toContain('You chose × 2: select this quantity on the store.');
      expect(text(fixture)).toContain('Not available for purchase yet');
      expect(text(fixture)).toContain('$54.99');
    });

    it('removes products that no longer exist only after a successful load, with Retry after an error', () => {
      cart.add('vip');
      cart.add('deleted-product');
      const fixture = loadWith(CheckoutPage, 'error');
      expect(text(fixture)).toContain('Could not load prices');
      expect(cart.lines().length).toBe(2);
      (fixture.nativeElement.querySelector('.empty-state button') as HTMLButtonElement).click();
      http.expectOne(LIST).flush({ products: [vip] });
      fixture.detectChanges();
      expect(cart.lines().map(line => line.slug)).toEqual(['vip']);
      expect(text(fixture)).toContain('Some items are no longer available and were removed from your cart.');
    });

    it('shows the empty cart message for checkout', () => {
      const fixture = loadWith(CheckoutPage, { products: [] });
      expect(text(fixture)).toContain('Add something to your cart before checking out.');
    });
  });
});
