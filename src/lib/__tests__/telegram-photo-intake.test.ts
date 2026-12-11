import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ query: vi.fn(), tx: vi.fn(), image: vi.fn(), send: vi.fn(), file: vi.fn() }));
vi.mock('@/lib/db', () => ({ query: m.query, withTransaction: async (fn: (c: unknown) => unknown) => fn({ query: m.tx }) }));
vi.mock('@/lib/storage/upload', () => ({ bildVerarbeiten: m.image }));
vi.mock('@/lib/telegram/client', () => ({ getFile: m.file, downloadTelegramFile: async () => Buffer.from('image'), sendMessage: m.send, sendChatAction: async () => {} }));
vi.mock('@/lib/site-url', () => ({ getSiteUrl: () => 'https://example.test' }));
vi.mock('@/lib/telegram/caption-preis', () => ({ parseCaptionPrice: (s: string) => s === '250 EUR' ? { amount: 250, currency: 'EUR' } : null, parsePreis: () => 250, preisHatMarker: () => true }));
import { produktAusFotoErstellen, buildErfolgsAntwort } from '@/lib/telegram/produkt-erstellung';
const receipt = { id: 'receipt', group_id: 'group', file_id: 'file', file_size: 50, caption: 'Ваза\n250 EUR\nФарфор', status: 'pending' };
const opts = { botToken: '123:secret', chatId: 7, messageId: 11, photos: [{ file_id: 'file', width: 10, height: 10 }], caption: receipt.caption, benutzerId: 'admin' };
beforeEach(() => {
 vi.clearAllMocks();
 m.file.mockResolvedValue({ file_path: 'photo.jpg' });
 m.image.mockResolvedValue({ url: '/image', format: 'jpeg' });
 m.query.mockResolvedValue({ rows: [receipt] });
 m.tx.mockImplementation(async (sql: string) => {
  if (sql.includes('FROM sebo.tg_photo_groups') && sql.includes('FOR UPDATE')) return { rows: [{ id: 'group', produkt_id: null, caption_applied: false }] };
  if (sql.includes('FROM sebo.tg_photo_receipts') && sql.includes('FOR UPDATE')) return { rows: [receipt] };
  if (sql.includes('caption IS NOT NULL')) return { rows: [{ caption: receipt.caption }] };
  if (sql.includes('INSERT INTO sebo.produkte')) return { rows: [{ id: 'product' }] };
  if (sql.includes('SELECT name, preis')) return { rows: [{ name: 'Ваза', preis: 250, waehrung: 'EUR', aktiv: false, b2c_mode: 'hidden' }] };
  if (sql.includes('FROM sebo.produkte') && sql.includes('FOR UPDATE')) return { rows: [{ aktiv: false, b2c_mode: 'hidden' }] };
  if (sql.includes('COUNT(*)')) return { rows: [{ received: 1, stored: 1 }] };
  return { rows: [] };
 });
});
it('creates a hidden draft with the explicit currency even with a marked price', async () => {
 const r = await produktAusFotoErstellen(opts);
 expect(r).toMatchObject({ ok: true, live: false, preis: 250, waehrung: 'EUR', received: 1, stored: 1 });
 const call = m.tx.mock.calls.find(([s]) => s.includes('INSERT INTO sebo.produkte'))!;
 expect(call[0]).toContain("false, 'hidden'");
 expect(call[1]).toContain('EUR');
 expect(call[1]).toContain('Фарфор');
});
it('shows review, currency, received count and no auto-publication promise', () => {
 const r = buildErfolgsAntwort({ ok: true, produktId: 'p', name: 'Ваза', editUrl: '', live: false, preis: 250, waehrung: 'EUR', received: 2, stored: 1 });
 expect(r.text).toContain('€');
 expect(r.text).toContain('1 из 2');
 expect(r.text).not.toContain('опубликовать сразу');
 expect(r.keyboard.inline_keyboard.flat().some(b => b.text.includes('Проверить'))).toBe(true);
});

it('preserves unknown price text and flags the placeholder for review', async () => {
 const caption = 'Часы\n250 CHF\n1930';
 const base = m.tx.getMockImplementation()!;
 m.tx.mockImplementation(async (sql: string, args: unknown[]) => {
  if (sql.includes('caption IS NOT NULL')) return { rows: [{ caption }] };
  if (sql.includes('SELECT name, preis')) return { rows: [{ name: 'Часы', preis: 1, waehrung: 'KZT', meta: { telegram_price_missing: true } }] };
  return base(sql, args);
 });
 expect(await produktAusFotoErstellen({ ...opts, caption })).toMatchObject({ ok: true, preis: null });
 const call = m.tx.mock.calls.find(([s]) => s.includes('INSERT INTO sebo.produkte'))!;
 expect(call[1]).toContain('250 CHF\n1930');
 expect(JSON.parse(call[1][6])).toEqual({ telegram_price_missing: true });
});
it('does not redownload or append a completed message on Telegram retry', async () => {
 const base = m.tx.getMockImplementation()!;
 m.query.mockResolvedValue({ rows: [{ ...receipt, status: 'done' }] });
 m.tx.mockImplementation(async (sql: string, args: unknown[]) => {
  if (sql.includes('FROM sebo.tg_photo_groups') && sql.includes('FOR UPDATE')) return { rows: [{ produkt_id: 'product', caption_applied: true }] };
  if (sql.includes('FROM sebo.tg_photo_receipts') && sql.includes('FOR UPDATE')) return { rows: [{ ...receipt, status: 'done' }] };
  return base(sql, args);
 });
 expect(await produktAusFotoErstellen(opts)).toMatchObject({ ok: true, produktId: 'product' });
 expect(m.file).not.toHaveBeenCalled();
 expect(m.tx.mock.calls.filter(([s]) => s.includes('INSERT INTO'))).toHaveLength(0);
});
it('rechecks receipt after taking the album lock when another delivery already committed', async () => {
 const base = m.tx.getMockImplementation()!;
 m.tx.mockImplementation(async (sql: string, args: unknown[]) => {
  if (sql.includes('FROM sebo.tg_photo_groups') && sql.includes('FOR UPDATE')) return { rows: [{ produkt_id: 'product', caption_applied: true }] };
  if (sql.includes('FROM sebo.tg_photo_receipts') && sql.includes('FOR UPDATE')) return { rows: [{ ...receipt, status: 'done' }] };
  return base(sql, args);
 });
 expect(await produktAusFotoErstellen(opts)).toMatchObject({ ok: true });
 expect(m.tx.mock.calls.filter(([s]) => s.includes('INSERT INTO'))).toHaveLength(0);
});
it('applies the first late album caption only to the untouched hidden draft', async () => {
 const base = m.tx.getMockImplementation()!;
 m.tx.mockImplementation(async (sql: string, args: unknown[]) => {
  if (sql.includes('FROM sebo.tg_photo_groups') && sql.includes('FOR UPDATE')) return { rows: [{ produkt_id: 'product', caption_applied: false }] };
  return base(sql, args);
 });
 await produktAusFotoErstellen({ ...opts, mediaGroupId: 'album' });
 const update = m.tx.mock.calls.find(([s]) => s.includes('UPDATE sebo.produkte'))!;
 expect(update[0]).toContain("aktiv=false AND b2c_mode='hidden'");
 expect(update[0]).toContain('name=$7');
 expect(update[1]).toEqual(['product', 'Ваза', 'Фарфор', 250, 'EUR', '{"telegram_price_missing":false}', 'Черновик · Telegram']);
 expect(m.tx.mock.calls.filter(([s]) => s.includes('INSERT INTO sebo.produkte'))).toHaveLength(0);
 expect(m.tx.mock.calls.filter(([s]) => s.includes('INSERT INTO sebo.produktbilder'))).toHaveLength(1);
});
it('keeps failed processing recoverable without creating a product', async () => {
 const log = vi.spyOn(console, 'error').mockImplementation(() => {});
 m.image.mockRejectedValueOnce(new Error('storage unavailable'));
 const r = await produktAusFotoErstellen(opts);
 expect(r).toMatchObject({ ok: false, receiptId: 'receipt' });
 expect(m.tx).not.toHaveBeenCalled();
 expect(m.query.mock.calls[1][0]).toContain("status <> 'done'");
 log.mockRestore();
});
it('does not fail open when receipt persistence fails', async () => {
 m.query.mockRejectedValueOnce(new Error('db unavailable'));
 await expect(produktAusFotoErstellen(opts)).rejects.toThrow('db unavailable');
 expect(m.file).not.toHaveBeenCalled();
});
it('keys receipts by bot identity, chat, and message without retaining the token', async () => {
 await produktAusFotoErstellen({ ...opts, mediaGroupId: 'album' });
 expect(m.query.mock.calls[0][1]).toEqual(['123', 7, 'album:album', 'admin', 11, 'file', null, receipt.caption]);
 expect(m.query.mock.calls[0][0]).toContain('ON CONFLICT (bot_id,chat_id,message_id)');
});
it('offers the direct next-product mini-app entry', () => {
 const r = buildErfolgsAntwort({ ok: true, produktId: 'p', name: 'Ваза', editUrl: '', live: false, preis: null, waehrung: 'KZT', received: 1, stored: 1 });
 expect(r.keyboard.inline_keyboard.flat()).toContainEqual({ text: '➕ Следующий товар', web_app: { url: 'https://example.test/tg/admin/produkte/neu' } });
});
it('retains a late photo for retry when its album product has been published', async () => {
 const log = vi.spyOn(console, 'error').mockImplementation(() => {});
 const base = m.tx.getMockImplementation()!;
 m.tx.mockImplementation(async (sql: string, args: unknown[]) => {
  if (sql.includes('FROM sebo.tg_photo_groups') && sql.includes('FOR UPDATE')) return { rows: [{ produkt_id: 'product', caption_applied: true }] };
  if (sql.includes('FROM sebo.produkte') && sql.includes('FOR UPDATE')) return { rows: [{ aktiv: true, b2c_mode: 'visible' }] };
  return base(sql, args);
 });
 const r = await produktAusFotoErstellen(opts);
 expect(r).toMatchObject({ ok: false, receiptId: 'receipt' });
 if (!r.ok) expect(r.error).toContain('Скройте товар');
 expect(m.tx.mock.calls.filter(([s]) => s.includes('INSERT INTO sebo.produktbilder'))).toHaveLength(0);
 log.mockRestore();
});
it('does not describe an already published retry as hidden or expose stale delete controls', () => {
 const r = buildErfolgsAntwort({ ok: true, produktId: 'p', name: 'Ваза', editUrl: '', live: true, preis: 250, waehrung: 'EUR', received: 1, stored: 1 });
 expect(r.text).not.toContain('Скрыт от покупателей');
 expect(r.keyboard.inline_keyboard.flat().some(b => 'callback_data' in b && b.callback_data?.startsWith('delprod:'))).toBe(false);
});
it('does not recreate a deleted product or offer a retry that cannot succeed', async () => {
 const log = vi.spyOn(console, 'error').mockImplementation(() => {});
 const base = m.tx.getMockImplementation()!;
 m.tx.mockImplementation(async (sql: string, args: unknown[]) => {
  if (sql.includes('FROM sebo.tg_photo_groups') && sql.includes('FOR UPDATE')) return { rows: [{ produkt_id: 'deleted', caption_applied: true }] };
  if (sql.includes('FROM sebo.produkte')) return { rows: [] };
  return base(sql, args);
 });
 const r = await produktAusFotoErstellen(opts);
 expect(r).toMatchObject({ ok: false });
 if (!r.ok) { expect(r.receiptId).toBeUndefined(); expect(r.error).toContain('удалён'); }
 expect(m.tx.mock.calls.filter(([s]) => s.includes('INSERT INTO'))).toHaveLength(0);
 log.mockRestore();
});
