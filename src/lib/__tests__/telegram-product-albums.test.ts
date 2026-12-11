import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ query: vi.fn(), photo: vi.fn(), album: vi.fn(), text: vi.fn() }));
vi.mock('@/lib/db', () => ({ query: m.query, withTransaction: (fn: (c: {query: typeof m.query}) => unknown) => fn({query: m.query}) }));
vi.mock('@/lib/db/produkte-public', () => ({ katalogProdukte: vi.fn() }));
vi.mock('@/lib/db/kontakt-kanaele', () => ({ kontaktKanaeleLaden: async () => ({ telegram_channel: 'galerie' }) }));
vi.mock('@/lib/telegram/client', () => ({ sendPhoto: m.photo, sendMediaGroup: m.album, sendMessage: m.text }));
vi.mock('@/lib/site-url', () => ({ getSiteUrl: () => 'https://example.test' }));
import { broadcastProduktInKanal } from '@/lib/telegram/neuheiten';

const product = { slug: 'vase', name: 'Ваза', preis: 120, waehrung: 'EUR', hauptbild_url: 'https://example.test/1.jpg' };
let images: string[], next: number, active: boolean;
beforeEach(() => {
  vi.resetAllMocks(); next = 100; active = true;
  images = ['https://example.test/1.jpg', 'https://example.test/2.jpg', 'https://example.test/3.jpg'];
  m.query.mockImplementation(async (sql: string) => ({ rows:
    sql.includes('FROM sebo.kanal_konten') ? [{ access_token: 'test', username: 'galerie_bot' }] :
    sql.includes('INSERT INTO sebo.telegram_product_posts') ? [{ id: 'post', produkt_id: 'p' }] :
    sql.includes('AS bilder') ? [{ ...product, bilder: images,aktiv:active,verkauft:false,lagerbestand:1,b2c_mode:'visible' }] : [] }));
  m.album.mockImplementation(async (_t, _c, urls: string[]) => urls.map(() => ({ message_id: next++ })));
  m.photo.mockImplementation(async () => ({ message_id: next++ }));
  m.text.mockResolvedValue({ message_id: 500 });
});
it('publishes every photo once in order, followed by one product text with both buttons', async () => {
  expect(await broadcastProduktInKanal(product)).toEqual({ ok: true });
  expect(m.album).toHaveBeenCalledWith('test', '@galerie', images);
  expect(m.photo).not.toHaveBeenCalled();
  expect(m.text.mock.calls[0][2]).toContain('Ваза');
  expect(m.text.mock.calls[0][3].reply_markup.inline_keyboard).toHaveLength(2);
  expect(m.album.mock.invocationCallOrder[0]).toBeLessThan(m.text.mock.invocationCallOrder[0]);
  expect(m.query.mock.calls.some(([sql, args]) => sql.includes('media_messages') && JSON.stringify(args).includes('101'))).toBe(true);
});
it('sends eleven photos as a ten-photo album and one photo without dropping the remainder', async () => {
  images = Array.from({ length: 11 }, (_, i) => `https://example.test/${i}.jpg`);
  expect((await broadcastProduktInKanal(product)).ok).toBe(true);
  expect(m.album.mock.calls[0][2]).toEqual(images.slice(0, 10));
  expect(m.photo.mock.calls[0][2]).toBe(images[10]);
  expect(m.text).toHaveBeenCalledOnce();
});
it('checkpoints sent image IDs before attempting the text and keeps an ambiguous result for reconciliation', async () => {
  m.text.mockRejectedValue(new Error('timeout'));
  expect((await broadcastProduktInKanal(product)).ok).toBe(false);
  const checkpoint = m.query.mock.calls.findIndex(([sql]) => sql.includes('media_messages'));
  expect(checkpoint).toBeGreaterThan(0);
  expect(m.query.mock.invocationCallOrder[checkpoint]).toBeLessThan(m.text.mock.invocationCallOrder[0]);
  expect(m.query.mock.calls.some(([sql]) => sql.includes("state='uncertain'"))).toBe(true);
});
it('deduplicates legacy duplicate main photos', async () => {
  images = [images[0], images[0], images[1]];
  await broadcastProduktInKanal(product);
  expect(m.album.mock.calls[0]?.[2]).toEqual([images[0], images[2]]);
});
it('stops later album batches after a concurrent hide and posts no available text or buttons', async () => {
  images = Array.from({ length: 12 }, (_, i) => `https://example.test/${i}.jpg`);
  m.album.mockImplementationOnce(async (_t, _c, urls: string[]) => {
    active = false;
    return urls.map(() => ({ message_id: next++ }));
  });
  expect((await broadcastProduktInKanal(product)).ok).toBe(true);
  expect(m.album).toHaveBeenCalledOnce();
  expect(m.photo).not.toHaveBeenCalled();
  expect(m.text.mock.calls[0][2]).toContain('Недоступно');
  expect(m.text.mock.calls[0][2]).not.toContain('Ваза');
  expect(m.text.mock.calls[0][3].reply_markup.inline_keyboard).toEqual([]);
});
