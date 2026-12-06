import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../config/api';
import { PublicProduct, PublicShopService, isPurchasable, safeHttpsUrl } from './public-shop.service';

const product = (slug: string): PublicProduct => ({
  slug, name: `Product ${slug}`, category: 'Perks', description: 'A test product.',
  price: 1499, currency: 'USD', badge: '', image: '', buyUrl: ''
});

describe('PublicShopService', () => {
  let service: PublicShopService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PublicShopService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the catalogue', () => {
    service.loadProducts();
    expect(service.listState()).toBe('loading');
    http.expectOne(`${API_URL}/shop/products`).flush({ products: [product('a')] });
    expect(service.listState()).toBe('ready');
    expect(service.products().map(item => item.slug)).toEqual(['a']);
  });

  it('calls onLoaded only after a successful list response', () => {
    const onLoaded = vi.fn();

    service.loadProducts(onLoaded);
    expect(onLoaded).not.toHaveBeenCalled(); // still loading
    http.expectOne(`${API_URL}/shop/products`).flush({}, { status: 500, statusText: 'Server Error' });
    expect(onLoaded).not.toHaveBeenCalled(); // error
    expect(service.listState()).toBe('error');

    service.loadProducts(onLoaded);
    const cancelled = http.expectOne(`${API_URL}/shop/products`);
    service.loadProducts(onLoaded); // replaces the previous request
    expect(cancelled.cancelled).toBe(true);
    http.expectOne(`${API_URL}/shop/products`).flush({ products: [product('a')] });
    expect(onLoaded).toHaveBeenCalledTimes(1);
    expect(onLoaded).toHaveBeenCalledWith([product('a')]);
  });

  it('cancels the request for an old slug so it can never overwrite the newer product', () => {
    service.loadProduct('old');
    const oldRequest = http.expectOne(`${API_URL}/shop/products/old`);
    service.loadProduct('new');
    const newRequest = http.expectOne(`${API_URL}/shop/products/new`);

    expect(oldRequest.cancelled).toBe(true);
    newRequest.flush({ product: product('new') });
    expect(service.product()?.slug).toBe('new');
    expect(service.productState()).toBe('ready');
  });

  it('shows "not found" for an unknown slug and "error" for other failures', () => {
    service.loadProduct('missing');
    http.expectOne(`${API_URL}/shop/products/missing`).flush({ message: 'Product not found.' }, { status: 404, statusText: 'Not Found' });
    expect(service.productState()).toBe('not-found');

    service.loadProduct('broken');
    http.expectOne(`${API_URL}/shop/products/broken`).flush({}, { status: 500, statusText: 'Server Error' });
    expect(service.productState()).toBe('error');
  });

  it('encodes the slug in the URL', () => {
    service.loadProduct('a/b?c');
    http.expectOne(`${API_URL}/shop/products/a%2Fb%3Fc`).flush({ product: product('a/b?c') });
    expect(service.productState()).toBe('ready');
  });
});

describe('safeHttpsUrl', () => {
  it('keeps https links only', () => {
    expect(safeHttpsUrl('https://store.example.com/vip')).toBe('https://store.example.com/vip');
    expect(safeHttpsUrl('  https://img.example.com/a.png ')).toBe('https://img.example.com/a.png');
    for (const bad of ['', null, undefined, 'http://x.com', 'javascript:alert(1)', '//x.com', 'data:image/png;base64,xx']) {
      expect(safeHttpsUrl(bad)).toBe('');
    }
  });
});

describe('isPurchasable', () => {
  it('accepts an https link with a host', () => {
    expect(isPurchasable('https://store.example.com/vip')).toBe(true);
  });

  it('refuses http, javascript:, empty and host-less links', () => {
    for (const bad of ['http://store.example.com/vip', 'javascript:alert(1)', '', '   ', null, undefined, 'https://', '//store.example.com']) {
      expect(isPurchasable(bad)).toBe(false);
    }
  });
});
