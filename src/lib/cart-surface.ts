import { useCart } from '@/lib/cart';

function activateStorage(name: string): void {
  if (useCart.persist.getOptions().name === name) return;
  let state: { items?: unknown; coupon_code?: unknown } = {};
  try { state = JSON.parse(localStorage.getItem(name) ?? '{}')?.state ?? {}; }
  catch { /* Corrupted or unavailable local storage starts an empty cart. */ }
  useCart.persist.setOptions({ name });
  useCart.setState({
    items: Array.isArray(state.items) ? state.items : [],
    coupon_code: typeof state.coupon_code === 'string' ? state.coupon_code : undefined,
    aktualisiert_am: Date.now(),
  });
}

export function activateTelegramCart(telegramId: number): void {
  if (Number.isSafeInteger(telegramId) && telegramId > 0) activateStorage(`vm_cart_tg_${telegramId}`);
}
export function activateWebsiteCart(): void { activateStorage('vm_cart_v1'); }
