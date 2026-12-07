import { CartService } from '../../../../core/shop/cart.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';

// Shared by the shop and product pages. Moved out of PortalPage; same messages.
export function addProductToCart(slug: string, cart: CartService, modal: DemoModalService, tr: (en: string, ar: string) => string): void {
  if (cart.add(slug)) {
    modal.open({ title: tr('Added to cart', 'تمت الإضافة إلى السلة'), message: tr('The item is in your cart.', 'المنتج في سلتك.'), tone: 'success' });
  } else {
    modal.open({ title: tr('Cart is full', 'السلة ممتلئة'), message: tr('Your cart can hold up to 50 different products. Remove one to add another.', 'يمكن أن تحتوي سلتك على 50 منتجًا مختلفًا كحد أقصى. احذف منتجًا لإضافة آخر.'), tone: 'warning' });
  }
}

export function productImageFailed(event: Event): void {
  const image = event.target as HTMLImageElement;
  image.hidden = true;
  image.parentElement?.classList.add('image-fallback-visible');
}
