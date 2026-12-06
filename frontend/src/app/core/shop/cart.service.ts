import { Injectable, computed, signal } from '@angular/core';
import type { PublicProduct } from './public-shop.service';

// The cart keeps ONLY { slug, quantity }. Prices, names, images and links always
// come from the API when the cart page is shown, never from storage.
export interface CartLine {
  slug: string;
  quantity: number;
}

export const CART_STORAGE_KEY = 'nightmare-rp.cart.v1';
export const MAX_QUANTITY = 10;
export const MAX_LINES = 50;

// Same format as the server's product slugs.
const SLUG_PATTERN = /^[a-z0-9-]{1,100}$/;

const isValidSlug = (value: unknown): value is string =>
  typeof value === 'string' && SLUG_PATTERN.test(value);

// Cleans whatever was stored (it may be old, corrupt or edited by hand):
// keeps only slug and quantity, drops bad lines, merges duplicates, applies the limits.
export function sanitizeCart(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];

  const lines: CartLine[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const { slug, quantity } = item as Record<string, unknown>;
    if (!isValidSlug(slug) || typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) continue;

    const existing = lines.find(line => line.slug === slug);
    if (existing) {
      existing.quantity = Math.min(MAX_QUANTITY, existing.quantity + quantity);
    } else if (lines.length < MAX_LINES) {
      lines.push({ slug, quantity: Math.min(MAX_QUANTITY, quantity) });
    }
  }
  return lines;
}

export interface PricedCartLine {
  slug: string;
  name: string;
  price: number; // cents
  currency: string;
  quantity: number;
  lineTotal: number; // cents
  buyUrl: string; // from the API, never stored
}

// Joins the cart to the current API products. All amounts are whole cents.
// Lines whose product is not in the list are left out of the rows and the total.
export function priceCart(lines: CartLine[], products: PublicProduct[]): { rows: PricedCartLine[]; total: number } {
  const bySlug = new Map(products.map(product => [product.slug, product]));
  const rows: PricedCartLine[] = [];
  for (const line of lines) {
    const product = bySlug.get(line.slug);
    if (!product) continue;
    rows.push({ slug: line.slug, name: product.name, price: product.price, currency: product.currency, quantity: line.quantity, lineTotal: product.price * line.quantity, buyUrl: product.buyUrl });
  }
  return { rows, total: rows.reduce((sum, row) => sum + row.lineTotal, 0) };
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly state = signal<CartLine[]>(this.read());

  readonly lines = this.state.asReadonly();
  readonly count = computed(() => this.state().reduce((sum, line) => sum + line.quantity, 0));

  constructor() {
    // Another tab changed the cart: reload it so the count stays in sync.
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', event => {
        if (event.key === CART_STORAGE_KEY || event.key === null) this.state.set(this.read());
      });
    }
  }

  // Returns false (and changes nothing) for an invalid slug or a full cart.
  add(slug: string): boolean {
    if (!isValidSlug(slug)) return false;
    const lines = this.state();
    const existing = lines.find(line => line.slug === slug);
    if (existing) {
      this.save(lines.map(line => line.slug === slug ? { ...line, quantity: Math.min(MAX_QUANTITY, line.quantity + 1) } : line));
      return true;
    }
    if (lines.length >= MAX_LINES) return false;
    this.save([...lines, { slug, quantity: 1 }]);
    return true;
  }

  // 0 or less removes the line, more than 10 becomes 10, a non-integer is ignored.
  setQuantity(slug: string, quantity: number): void {
    if (!Number.isInteger(quantity)) return;
    if (quantity <= 0) return this.remove(slug);
    this.save(this.state().map(line => line.slug === slug ? { ...line, quantity: Math.min(MAX_QUANTITY, quantity) } : line));
  }

  remove(slug: string): void {
    this.save(this.state().filter(line => line.slug !== slug));
  }

  clear(): void {
    this.save([]);
  }

  // Removes lines whose product is no longer sold. Call it ONLY with a list from a
  // successful API response. Returns how many lines were removed.
  keepOnly(availableSlugs: Iterable<string>): number {
    const available = new Set(availableSlugs);
    const kept = this.state().filter(line => available.has(line.slug));
    const removed = this.state().length - kept.length;
    if (removed > 0) this.save(kept);
    return removed;
  }

  private read(): CartLine[] {
    try {
      const stored = localStorage.getItem(CART_STORAGE_KEY);
      return stored ? sanitizeCart(JSON.parse(stored)) : [];
    } catch {
      return [];
    }
  }

  // The cart in memory always changes; saving may fail (private mode, full storage).
  private save(lines: CartLine[]): void {
    this.state.set(lines);
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // Keep working for this tab only.
    }
  }
}
