import { Component, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { API_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/i18n/language.service';
import { centsToDollars, dollarsToCents } from '../../../../core/shop/money';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';
import { sendOnce } from '../../../../core/ui/send-once';

// A product as GET /api/shop/manage returns it (price in cents).
interface ManagedProduct { id: string; slug: string; name: string; category: string; description: string; price: number; currency: string; badge: string; image: string; buyUrl: string; active: boolean; createdBy: string | null; }
interface ShopPermissions { create: boolean; edit: boolean; delete: boolean; }

// Empty, or https:// followed by a domain name (the server checks again).
const HTTPS_URL_PATTERN = /^(https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:[/?#]\S*)?)?$/;
const priceValidator: ValidatorFn = control => dollarsToCents(String(control.value ?? '')) === null ? { price: true } : null;

// Shop management (/admin/shop). Moved out of PortalPage; same requests, same form rules, same template and styles.
@Component({
  selector: 'nr-shop-admin-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './shop-admin-page.html',
  styleUrl: './shop-admin-page.scss'
})
export class ShopAdminPage {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);

  readonly realProducts = signal<ManagedProduct[]>([]);
  // True while a write (save, delete, decision) is in flight: a second click sends nothing.
  readonly sending = signal(false);
  readonly shopCan = signal<ShopPermissions>({ create: false, edit: false, delete: false });
  // 'new' while creating, a product id while editing, null when the form is closed.
  readonly editingProductId = signal<string | null>(null);
  readonly productForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(80)]],
    category: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40)]],
    description: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]],
    price: ['', [Validators.required, priceValidator]],
    badge: ['', Validators.maxLength(20)],
    image: ['', [Validators.maxLength(500), Validators.pattern(HTTPS_URL_PATTERN)]],
    buyUrl: ['', [Validators.maxLength(500), Validators.pattern(HTTPS_URL_PATTERN)]],
    active: [false]
  });

  constructor() {
    this.loadManageProducts();
  }

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  // Real shop admin. Buttons follow shopCan (sent by the server); the server checks again.
  private loadManageProducts(): void {
    this.http
      .get<{ products: ManagedProduct[]; can: ShopPermissions }>(`${API_URL}/shop/manage`, { withCredentials: true })
      .subscribe({
        next: response => { this.realProducts.set(response.products); this.shopCan.set(response.can); },
        error: () => this.modal.open({ title: 'Could not load products', message: 'Log in with Discord again and refresh the page.', tone: 'warning' })
      });
  }

  priceLabel(cents: number): string { return `$${centsToDollars(cents)}`; }

  openProductEditor(product?: ManagedProduct): void {
    this.editingProductId.set(product ? product.id : 'new');
    this.productForm.reset(product
      ? { name: product.name, category: product.category, description: product.description, price: centsToDollars(product.price), badge: product.badge, image: product.image, buyUrl: product.buyUrl, active: product.active }
      : { name: '', category: '', description: '', price: '', badge: '', image: '', buyUrl: '', active: false });
  }

  closeProductEditor(): void { this.editingProductId.set(null); }

  saveProduct(): void {
    this.productForm.markAllAsTouched();
    const editing = this.editingProductId();
    const value = this.productForm.getRawValue();
    // The one place where the typed dollars become whole cents.
    const price = dollarsToCents(value.price);
    if (!editing || this.productForm.invalid || price === null) return;
    if (editing === 'new' ? !this.shopCan().create : !this.shopCan().edit) return;

    const body = {
      name: value.name.trim(),
      category: value.category.trim(),
      description: value.description.trim(),
      price,
      badge: value.badge.trim(),
      image: value.image.trim(),
      buyUrl: value.buyUrl.trim(),
      active: value.active
    };
    const request = editing === 'new'
      ? this.http.post(`${API_URL}/shop`, body, { withCredentials: true })
      : this.http.patch(`${API_URL}/shop/${editing}`, body, { withCredentials: true });
    sendOnce(this.sending, () => request, {
      next: () => {
        this.closeProductEditor();
        this.loadManageProducts();
        this.modal.open({ title: 'Product saved', message: body.active ? 'The product is visible in the shop.' : 'The product is saved but hidden from the shop.', tone: 'success' });
      },
      error: (error: HttpErrorResponse) => this.modal.open({ title: 'Product not saved', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
    });
  }

  requestDeleteProduct(product: ManagedProduct): void {
    if (this.sending()) return; // a write from this page is still in flight
    if (!this.shopCan().delete) return;
    this.modal.open({
      title: 'Delete product',
      message: `Delete “${product.name}”? This cannot be undone.`,
      tone: 'warning',
      confirmLabel: 'Delete',
      onConfirm: () => sendOnce(this.sending, () => this.http.delete(`${API_URL}/shop/${product.id}`, { withCredentials: true }), {
        next: () => { this.closeProductEditor(); this.loadManageProducts(); this.modal.open({ title: 'Product deleted', message: 'The product was deleted.', tone: 'success' }); },
        error: (error: HttpErrorResponse) => this.modal.open({ title: 'Product not deleted', message: error.error?.message ?? 'Log in again, refresh the page and retry.', tone: 'warning' })
      })
    });
  }
}
