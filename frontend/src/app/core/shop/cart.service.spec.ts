import { TestBed } from '@angular/core/testing';
import { CART_STORAGE_KEY, CartService, MAX_LINES, priceCart } from './cart.service';
import type { PublicProduct } from './public-shop.service';

const store = (value: unknown) => localStorage.setItem(CART_STORAGE_KEY, typeof value === 'string' ? value : JSON.stringify(value));
const stored = () => JSON.parse(localStorage.getItem(CART_STORAGE_KEY) ?? 'null');
const newCart = () => TestBed.inject(CartService);

const product = (slug: string, price: number): PublicProduct => ({
  slug, name: `Product ${slug}`, category: 'Perks', description: 'A test product.',
  price, currency: 'USD', badge: '', image: '', buyUrl: ''
});

describe('CartService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
  });

  afterEach(() => vi.restoreAllMocks());

  it('adds a slug, increases it when added again, and stores only slug and quantity', () => {
    const cart = newCart();
    expect(cart.add('vip-membership')).toBe(true);
    expect(cart.add('vip-membership')).toBe(true);
    expect(cart.lines()).toEqual([{ slug: 'vip-membership', quantity: 2 }]);
    expect(stored()).toEqual([{ slug: 'vip-membership', quantity: 2 }]);
  });

  it('counts the sum of quantities', () => {
    const cart = newCart();
    cart.add('a');
    cart.add('a');
    cart.add('b');
    expect(cart.count()).toBe(3);
  });

  it('caps a line at 10', () => {
    const cart = newCart();
    for (let i = 0; i < 15; i++) cart.add('a');
    expect(cart.lines()[0].quantity).toBe(10);
    cart.setQuantity('a', 11);
    expect(cart.lines()[0].quantity).toBe(10);
  });

  it('refuses a 51st line and an invalid slug', () => {
    const cart = newCart();
    for (let i = 0; i < MAX_LINES; i++) expect(cart.add(`p-${i}`)).toBe(true);
    expect(cart.add('one-too-many')).toBe(false);
    expect(cart.lines().length).toBe(MAX_LINES);
    expect(cart.add('p-0')).toBe(true); // an existing line can still grow
    expect(cart.add('Bad Slug!')).toBe(false);
    expect(cart.add('x'.repeat(101))).toBe(false);
  });

  it('setQuantity: 0 or negative removes the line, a non-integer is ignored', () => {
    const cart = newCart();
    cart.add('a');
    cart.add('b');
    cart.add('c');
    cart.setQuantity('a', 0);
    cart.setQuantity('b', -3);
    cart.setQuantity('c', 2.5);
    expect(cart.lines()).toEqual([{ slug: 'c', quantity: 1 }]);
  });

  it('remove and clear', () => {
    const cart = newCart();
    cart.add('a');
    cart.add('b');
    cart.remove('a');
    expect(cart.lines().map(line => line.slug)).toEqual(['b']);
    cart.clear();
    expect(cart.lines()).toEqual([]);
    expect(stored()).toEqual([]);
  });

  it('starts empty with corrupt JSON or the wrong shape', () => {
    store('{not json');
    expect(newCart().lines()).toEqual([]);
    TestBed.resetTestingModule();
    store({ slug: 'a', quantity: 1 });
    expect(newCart().lines()).toEqual([]);
  });

  it('cleans a cart edited by hand: quantity 999 capped, extra fields dropped, bad lines removed', () => {
    store([
      { slug: 'vip', quantity: 999, price: 1, name: 'Hacked', image: 'javascript:x' },
      { slug: 'bad slug', quantity: 1 },
      { slug: 42, quantity: 1 },
      { slug: 'half', quantity: 1.5 },
      { slug: 'zero', quantity: 0 },
      { slug: 'text', quantity: '3' },
      null,
      { slug: 'vip', quantity: 2 }
    ]);
    const cart = newCart();
    expect(cart.lines()).toEqual([{ slug: 'vip', quantity: 10 }]);
  });

  it('keeps only the first 50 lines from storage', () => {
    store(Array.from({ length: 60 }, (_, i) => ({ slug: `p-${i}`, quantity: 1 })));
    expect(newCart().lines().length).toBe(MAX_LINES);
  });

  it('keepOnly removes unknown slugs and says how many', () => {
    const cart = newCart();
    cart.add('kept');
    cart.add('deleted');
    cart.add('hidden');
    expect(cart.keepOnly(['kept', 'other'])).toBe(2);
    expect(cart.lines()).toEqual([{ slug: 'kept', quantity: 1 }]);
    expect(cart.keepOnly(['kept'])).toBe(0);
  });

  it('starts empty when localStorage throws on read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(newCart().lines()).toEqual([]);
  });

  it('keeps working in memory when localStorage throws on write', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    const cart = newCart();
    expect(cart.add('a')).toBe(true);
    expect(cart.count()).toBe(1);
  });

  it('follows changes made in another tab (storage event)', () => {
    const cart = newCart();
    store([{ slug: 'from-other-tab', quantity: 3 }]);
    window.dispatchEvent(new StorageEvent('storage', { key: CART_STORAGE_KEY }));
    expect(cart.count()).toBe(3);
  });
});

describe('priceCart', () => {
  it('computes line totals and the total in whole cents from API prices only', () => {
    const { rows, total } = priceCart(
      [{ slug: 'a', quantity: 3 }, { slug: 'b', quantity: 1 }, { slug: 'gone', quantity: 2 }],
      [product('a', 1499), product('b', 29)]
    );
    expect(rows.map(row => [row.slug, row.lineTotal])).toEqual([['a', 4497], ['b', 29]]);
    expect(total).toBe(4526);
    expect(rows.map(row => row.buyUrl)).toEqual(['', '']); // copied from the API product
    expect(Number.isInteger(total)).toBe(true);
  });
});
