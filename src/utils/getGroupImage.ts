import type { Product } from '../types/product';
import type { ProductGroup } from '../types/productGroup';

// `focusedProduct` is now tracked per-card (local component state) instead
// of on a shared service, since only the one card with a focused input
// ever needs to resolve a "big SKU" image — this is a pure function of
// that card's own state, not shared/global data.
export function getGroupImage(
  group: ProductGroup,
  focusedProduct: Product | null,
): string {
  const isBigFocusedSku =
    !!focusedProduct &&
    group.products.includes(focusedProduct) &&
    focusedProduct.patti === 0;

  if (group.isVideo) {
    if (isBigFocusedSku && group.zipperGifImageURL) {
      return group.zipperGifImageURL;
    }
    if (group.gifImageURL) {
      return group.gifImageURL;
    }
  }

  if (isBigFocusedSku && group.zipperImageURL) {
    return group.zipperImageURL;
  }
  return group.imageURL;
}
