import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { API_URL } from '../../../../core/config/api';
import { DemoModalData, DemoModalService } from '../../../../core/ui/demo-modal.service';
import { ShopAdminPage } from './shop-admin-page';

const product = { id: 'p1', slug: 'vip', name: 'VIP Pass', category: 'Perks', description: 'Monthly supporter perks.', price: 1499, currency: 'USD', badge: 'NEW', image: '', buyUrl: 'https://store.example.com/vip', active: true, createdBy: null };
const MANAGE = `${API_URL}/shop/manage`;
const allowAll = { create: true, edit: true, delete: true };
const form = { name: '  Gold Pack  ', category: ' Perks ', description: '  A pack of gold coins.  ', price: '14.99', badge: ' HOT ', image: '', buyUrl: 'https://store.example.com/gold', active: false };

describe('ShopAdminPage', () => {
  let http: HttpTestingController;
  let open: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: TranslocoService, useValue: { setActiveLang: () => undefined } }]
    });
    http = TestBed.inject(HttpTestingController);
    open = vi.spyOn(TestBed.inject(DemoModalService), 'open');
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const create = (can = allowAll) => {
    const fixture = TestBed.createComponent(ShopAdminPage);
    const request = http.expectOne(MANAGE);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ products: [product], can });
    fixture.detectChanges();
    return fixture;
  };
  const lastModal = () => open.mock.calls[open.mock.calls.length - 1][0] as DemoModalData;

  it('loads the products with credentials on creation and shows prices from cents', () => {
    const fixture = create();
    const cells = [...fixture.nativeElement.querySelectorAll('tbody tr td')].map((cell: Element) => cell.textContent?.trim());
    expect(cells[0]).toBe('VIP PassNEW');
    expect(cells[2]).toBe('$14.99 USD');
    expect(fixture.nativeElement.textContent).toContain('Create product');
  });

  it('shows the error message when the products cannot be loaded', () => {
    const fixture = TestBed.createComponent(ShopAdminPage);
    http.expectOne(MANAGE).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(open).toHaveBeenCalledWith({ title: 'Could not load products', message: 'Log in with Discord again and refresh the page.', tone: 'warning' });
  });

  it('creates a product with POST /shop, the price in whole cents and trimmed text, then reloads', () => {
    const page = create().componentInstance;
    page.openProductEditor();
    page.productForm.setValue(form);
    page.saveProduct();
    const request = http.expectOne(`${API_URL}/shop`);
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ name: 'Gold Pack', category: 'Perks', description: 'A pack of gold coins.', price: 1499, badge: 'HOT', image: '', buyUrl: 'https://store.example.com/gold', active: false });
    request.flush({}, { status: 201, statusText: 'Created' });
    http.expectOne(MANAGE).flush({ products: [product], can: allowAll });
    expect(page.editingProductId()).toBeNull();
    expect(lastModal()).toEqual({ title: 'Product saved', message: 'The product is saved but hidden from the shop.', tone: 'success' });
  });

  it('edits a product with PATCH /shop/:id and shows the server message on an error', () => {
    const page = create().componentInstance;
    page.openProductEditor(product);
    expect(page.productForm.getRawValue().price).toBe('14.99');
    page.productForm.controls.price.setValue('20');
    page.saveProduct();
    const request = http.expectOne(`${API_URL}/shop/p1`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body.price).toBe(2000);
    request.flush({ success: false, message: 'Product not found.' }, { status: 404, statusText: 'Not Found' });
    expect(lastModal()).toEqual({ title: 'Product not saved', message: 'Product not found.', tone: 'warning' });
    expect(page.editingProductId()).toBe('p1');
  });

  it('sends nothing for a bad price or a non-https link', () => {
    const page = create().componentInstance;
    for (const bad of [{ price: '14.999' }, { price: '14,99' }, { price: '-1' }, { image: 'http://store.example.com/a.png' }, { buyUrl: 'javascript:alert(1)' }]) {
      page.openProductEditor();
      page.productForm.setValue({ ...form, ...bad });
      page.saveProduct();
    }
    http.expectNone(`${API_URL}/shop`);
  });

  it('follows the permissions sent by the server: no create, edit or delete without them', () => {
    const fixture = create({ create: false, edit: false, delete: false });
    const page = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).not.toContain('Create product');
    page.openProductEditor();
    page.productForm.setValue(form);
    page.saveProduct();
    page.openProductEditor(product);
    page.saveProduct();
    const calls = open.mock.calls.length;
    page.requestDeleteProduct(product);
    expect(open.mock.calls.length).toBe(calls);
    http.expectNone(`${API_URL}/shop`);
    http.expectNone(`${API_URL}/shop/p1`);
  });

  it('deletes only after the confirmation, with DELETE /shop/:id, then reloads', () => {
    const page = create().componentInstance;
    page.requestDeleteProduct(product);
    http.expectNone(`${API_URL}/shop/p1`);
    expect(lastModal().confirmLabel).toBe('Delete');
    lastModal().onConfirm!();
    const request = http.expectOne(`${API_URL}/shop/p1`);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.withCredentials).toBe(true);
    request.flush({});
    http.expectOne(MANAGE).flush({ products: [], can: allowAll });
    expect(lastModal()).toEqual({ title: 'Product deleted', message: 'The product was deleted.', tone: 'success' });
  });

  it('saves a product once only: a second click while the request is in flight sends nothing', () => {
    const page = create().componentInstance;
    page.openProductEditor();
    page.productForm.setValue(form);
    page.saveProduct();
    page.saveProduct();
    expect(page.sending()).toBe(true);
    const calls = open.mock.calls.length;
    page.requestDeleteProduct(product); // one write at a time on this page
    expect(open.mock.calls.length).toBe(calls);
    http.expectOne(`${API_URL}/shop`).flush({ success: false, message: 'You do not have permission to perform this action' }, { status: 403, statusText: 'Forbidden' });
    expect(page.sending()).toBe(false);
    expect(lastModal()).toEqual({ title: 'Product not saved', message: 'You do not have permission to perform this action', tone: 'warning' });
  });

  it('deletes a product once only: a second click while the request is in flight sends nothing', () => {
    const page = create().componentInstance;
    page.requestDeleteProduct(product);
    const confirm = lastModal().onConfirm!;
    confirm();
    const calls = open.mock.calls.length;
    page.requestDeleteProduct(product);
    confirm();
    expect(open.mock.calls.length).toBe(calls);
    http.expectOne(`${API_URL}/shop/p1`).flush({ success: false, message: 'Product not found.' }, { status: 404, statusText: 'Not Found' });
    expect(page.sending()).toBe(false);
    expect(lastModal()).toEqual({ title: 'Product not deleted', message: 'Product not found.', tone: 'warning' });
  });
});
