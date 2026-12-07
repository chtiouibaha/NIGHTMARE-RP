import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { CartService, MAX_LINES } from '../../../../core/shop/cart.service';
import { PublicProduct } from '../../../../core/shop/public-shop.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { ProductPage } from './product-page';
import { ShopPage } from './shop-page';

const vip: PublicProduct = { slug: 'vip', name: 'VIP pass', category: 'Membership', description: 'Priority queue.', price: 1499, currency: 'USD', badge: 'New', image: 'https://cdn.example.com/vip.png', buyUrl: 'https://store.example.com/vip' };
const car: PublicProduct = { slug: 'car', name: 'Sports car', category: 'Vehicle', description: 'Fast.', price: 2500, currency: 'USD', badge: '', image: 'http://insecure.example.com/car.png', buyUrl: 'http://store.example.com/car' };
const LIST = `${API_URL}/shop/products`;

describe('public shop pages', () => {
  let http: HttpTestingController;
  let open: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        provideRouter([{ path: 'shop', component: ShopPage }, { path: 'shop/product/:slug', component: ProductPage }]),
        { provide: TranslocoService, useValue: { setActiveLang: () => undefined } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    open = vi.spyOn(TestBed.inject(DemoModalService), 'open');
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  describe('ShopPage', () => {
    it('loads the products without credentials, lists them, and then drops cart lines for products that no longer exist', () => {
      const cart = TestBed.inject(CartService);
      cart.add('vip');
      cart.add('deleted-product');
      const fixture = TestBed.createComponent(ShopPage);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Loading products…');
      const request = http.expectOne(LIST);
      expect(request.request.method).toBe('GET');
      expect(request.request.withCredentials).toBe(false);
      request.flush({ products: [vip, car] });
      fixture.detectChanges();
      const text = fixture.nativeElement.textContent;
      expect(text).toContain('VIP pass');
      expect(text).toContain('Sports car');
      expect(cart.lines()).toEqual([{ slug: 'vip', quantity: 1 }]);
      // Only https images are shown.
      expect([...fixture.nativeElement.querySelectorAll('img')].map((img: HTMLImageElement) => img.getAttribute('src'))).toEqual(['https://cdn.example.com/vip.png']);
    });

    it('shows the error state, keeps the cart, and retries with the same request', () => {
      const cart = TestBed.inject(CartService);
      cart.add('vip');
      const fixture = TestBed.createComponent(ShopPage);
      http.expectOne(LIST).flush({ message: 'Down' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Could not load the shop');
      expect(cart.lines()).toEqual([{ slug: 'vip', quantity: 1 }]);
      (fixture.nativeElement.querySelector('.empty-state button') as HTMLButtonElement).click();
      http.expectOne(LIST).flush({ products: [] });
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('No products yet');
    });

    it('adds to the cart with a message, and says when the cart is full', () => {
      const cart = TestBed.inject(CartService);
      const page = TestBed.createComponent(ShopPage).componentInstance;
      http.expectOne(LIST).flush({ products: [vip] });
      page.addToCart('vip');
      expect(cart.lines()).toEqual([{ slug: 'vip', quantity: 1 }]);
      expect(open).toHaveBeenLastCalledWith({ title: 'Added to cart', message: 'The item is in your cart.', tone: 'success' });
      for (let index = 1; index < MAX_LINES; index++) cart.add(`product-${index}`);
      page.addToCart('one-too-many');
      expect(open).toHaveBeenLastCalledWith({ title: 'Cart is full', message: 'Your cart can hold up to 50 different products. Remove one to add another.', tone: 'warning' });
      expect(cart.lines().length).toBe(MAX_LINES);
    });

    it('hides a broken image and shows the letter instead', () => {
      const page = TestBed.createComponent(ShopPage).componentInstance;
      http.expectOne(LIST).flush({ products: [] });
      const art = document.createElement('div');
      const image = document.createElement('img');
      art.appendChild(image);
      page.productImageFailed({ target: image } as unknown as Event);
      expect(image.hidden).toBe(true);
      expect(art.classList.contains('image-fallback-visible')).toBe(true);
    });
  });

  describe('ProductPage', () => {
    it('loads the product from the URL slug, and again when only the slug changes', async () => {
      const harness = await RouterTestingHarness.create();
      const page = await harness.navigateByUrl('/shop/product/vip', ProductPage);
      const request = http.expectOne(`${LIST}/vip`);
      expect(request.request.method).toBe('GET');
      expect(request.request.withCredentials).toBe(false);
      request.flush({ product: vip });
      harness.detectChanges();
      const element: HTMLElement = harness.routeNativeElement!;
      expect(element.textContent).toContain('VIP pass');
      expect(element.querySelector<HTMLAnchorElement>('a[target="_blank"]')!.getAttribute('href')).toBe('https://store.example.com/vip');
      expect(await harness.navigateByUrl('/shop/product/car', ProductPage)).toBe(page);
      http.expectOne(`${LIST}/car`).flush({ product: car });
      harness.detectChanges();
      expect(page.slug()).toBe('car');
      expect(element.textContent).toContain('Sports car');
      // An http buy link is never shown.
      expect(element.querySelector('a[target="_blank"]')).toBeNull();
      expect(element.textContent).toContain('Not available for purchase yet.');
    });

    it('shows "not found" for a 404 and an error with a retry for other failures', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/shop/product/missing', ProductPage);
      http.expectOne(`${LIST}/missing`).flush({ message: 'Not found' }, { status: 404, statusText: 'Not Found' });
      harness.detectChanges();
      expect(harness.routeNativeElement!.textContent).toContain('Product not found');
      await harness.navigateByUrl('/shop/product/vip', ProductPage);
      http.expectOne(`${LIST}/vip`).flush({ message: 'Down' }, { status: 500, statusText: 'Server Error' });
      harness.detectChanges();
      const element: HTMLElement = harness.routeNativeElement!;
      expect(element.textContent).toContain('Could not load the product');
      element.querySelector<HTMLButtonElement>('.empty-state button')!.click();
      http.expectOne(`${LIST}/vip`).flush({ product: vip });
      harness.detectChanges();
      expect(element.textContent).toContain('VIP pass');
    });

    it('adds the product to the cart with a message', async () => {
      const harness = await RouterTestingHarness.create();
      const page = await harness.navigateByUrl('/shop/product/vip', ProductPage);
      http.expectOne(`${LIST}/vip`).flush({ product: vip });
      page.addToCart('vip');
      expect(TestBed.inject(CartService).lines()).toEqual([{ slug: 'vip', quantity: 1 }]);
      expect(open).toHaveBeenLastCalledWith({ title: 'Added to cart', message: 'The item is in your cart.', tone: 'success' });
    });
  });
});
