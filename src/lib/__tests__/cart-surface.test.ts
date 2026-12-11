// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { useCart } from '@/lib/cart';
import { activateTelegramCart } from '@/lib/cart-surface';
const item = (id: string) => ({ produkt_id: id, slug: id, name: id, einzelpreis_cents: 100, waehrung: 'KZT' as const, bild_url: null, tax_rate: 12, tax_exempt: false, ist_seminar: false });
it('keeps persisted browser and Telegram-account carts separate when users switch', () => {
  localStorage.clear(); useCart.persist.setOptions({ name: 'vm_cart_v1' }); useCart.getState().leeren();
  useCart.getState().hinzufuegen(item('browser'));
  activateTelegramCart(42); expect(useCart.getState().items).toHaveLength(0);
  useCart.getState().hinzufuegen(item('telegram-a'));
  activateTelegramCart(43); expect(useCart.getState().items).toHaveLength(0);
  useCart.getState().hinzufuegen(item('telegram-b'));
  activateTelegramCart(42); expect(useCart.getState().items.map(i => i.produkt_id)).toEqual(['telegram-a']);
});
