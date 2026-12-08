/** Most pieces of one product a cart can hold. */
export const CART_LIMIT = 100;

/** Number of different products in the cart, skipping ones that no longer exist. */
export const cartCount = (cart: Record<string, number>, productIds: string[]) =>
  Object.keys(cart).filter((id) => productIds.includes(id)).length;

/** How many more pieces can be added, given stock and what is already in the cart. */
export const cartRoom = (maxQty: number, inCart: number) => Math.max(0, Math.min(maxQty, CART_LIMIT) - inCart);

/** True when this many pieces cannot be ordered right now. */
export const isShort = (product: { active: boolean; maxQty: number }, qty: number) => !product.active || qty > product.maxQty;
