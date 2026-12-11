import { describe, expect, it } from 'vitest';
import { buildCustomerMainMenu, commandsForRole } from '@/lib/telegram/bot-menu';
import { buildAdminMainMenu } from '@/lib/telegram/admin-bot-menu';
import { groupEntryUrl, isPrivateCallback, parseProductStart } from '@/lib/telegram/navigation';

describe('private bot navigation', () => {
  it('gives a guest direct actions including Лента and preserves the showcase label', () => {
    const buttons = buildCustomerMainMenu('https://example.test', { kaufenAktiv: false }).inline_keyboard.flat();
    expect(buttons).toEqual([
      { text: '🛍 Витрина', web_app: { url: 'https://example.test/tg' } },
      { text: '🎬 Лента', web_app: { url: 'https://example.test/tg/instagram' } },
      { text: '✨ Новинки', callback_data: 'neu' },
      { text: '✉ Спросить куратора', callback_data: 'contact' },
      { text: '👤 Мой профиль', web_app: { url: 'https://example.test/tg/profil' } },
    ]);
  });
  it('adds personal orders and favorites to the same entry points for linked customers', () => {
    const guest = buildCustomerMainMenu('https://example.test').inline_keyboard;
    const linked = buildCustomerMainMenu('https://example.test', { linked: true }).inline_keyboard;
    expect(linked.slice(0, 3)).toEqual(guest);
    expect(linked.slice(3)).toEqual([[
      { text: '📋 Мои заказы', web_app: { url: 'https://example.test/tg/orders' } },
      { text: '❤ Избранное', web_app: { url: 'https://example.test/tg/wunschliste' } },
    ]]);
  });
  it('shows VIP only for a linked active member', () => {
    expect(JSON.stringify(buildCustomerMainMenu('https://example.test', { linked: true, vip: true }))).toContain('/tg/vip');
    expect(JSON.stringify(buildCustomerMainMenu('https://example.test', { linked: false, vip: true }))).not.toContain('/tg/vip');
  });
  it('separates administrator commands from public commands', () => {
    expect(commandsForRole('guest').map(c=>c.command)).toEqual(['start', 'menu', 'shop', 'instagram', 'reels', 'neu', 'kontakt', 'help']);
    expect(commandsForRole('customer').map(c=>c.command)).toEqual(['start', 'menu', 'shop', 'instagram', 'reels', 'neu', 'kontakt', 'help', 'orders', 'status', 'wishlist']);
    expect(commandsForRole('admin').map(c=>c.command)).toContain('report');
  });
  it('prioritizes adding products and everyday admin work', () => {
    expect(buildAdminMainMenu('https://example.test').inline_keyboard.flat().slice(0,5).map(b=>'web_app' in b && b.web_app.url)).toEqual(['/tg/admin/produkte/neu','/tg/admin','/tg/admin/inbox','/tg/admin/produkte','/tg/admin/kanal'].map(p=>'https://example.test'+p));
  });
});
describe('public group boundary', () => {
  it('only redirects recognized commands explicitly addressed to this bot', () => {
    expect(groupEntryUrl('/orders@GalleryBot GDT-42', 'gallerybot')).toBe('https://t.me/gallerybot?start=menu');
    for (const text of ['hello','/orders','/orders@other','/unknown@GalleryBot','/start@GalleryBot secret-token']) {
      const result = groupEntryUrl(text,'gallerybot');
      expect(result === null || result === 'https://t.me/gallerybot?start=menu').toBe(true);
      if (!text.startsWith('/start@')) expect(result).toBeNull();
    }
  });
  it('rejects callbacks from groups or another actor', () => {
    expect(isPrivateCallback({ from: { id: 4 }, message: { chat: { id: 4, type: 'private' } } })).toBe(true);
    expect(isPrivateCallback({ from: { id: 5 }, message: { chat: { id: 4, type: 'private' } } })).toBe(false);
    expect(isPrivateCallback({ from: { id: 4 }, message: { chat: { id: -4, type: 'group' } } })).toBe(false);
  });
  it('parses UUID product intent without accepting malformed link tokens', () => {
    const id='12345678-1234-1234-1234-123456789abc';
    expect(parseProductStart('item_'+id)).toEqual({id,intent:'item'});
    expect(parseProductStart('ask_'+id)).toEqual({id,intent:'ask'});
    expect(parseProductStart('item_secret')).toBeNull();
  });
});
