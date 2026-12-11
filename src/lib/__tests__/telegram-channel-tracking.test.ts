import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ query: vi.fn(), send: vi.fn() }));
vi.mock('@/lib/db', () => ({ query: mocks.query, withTransaction: (fn: (c: {query: typeof mocks.query}) => unknown) => fn({query: mocks.query}) }));
vi.mock('@/lib/db/produkte-public', () => ({ katalogProdukte: vi.fn() }));
vi.mock('@/lib/db/kontakt-kanaele', () => ({ kontaktKanaeleLaden: async () => ({ telegram_channel: '@galeriederzeit' }) }));
vi.mock('@/lib/telegram/client', () => ({ sendPhoto: mocks.send, sendMessage: mocks.send }));
vi.mock('@/lib/site-url', () => ({ getSiteUrl: () => 'https://example.test' }));
import { broadcastProduktInKanal } from '@/lib/telegram/neuheiten';
const product = { slug: 'vase', name: 'Ваза', preis: 0, waehrung: 'EUR', hauptbild_url: null };
beforeEach(() => { mocks.query.mockReset(); mocks.send.mockReset(); });
it('records the returned message ID after reserving the post', async () => {
  mocks.query.mockResolvedValueOnce({ rows: [{ access_token: 'test' }] }).mockResolvedValueOnce({ rows: [{ id: 'post' }] }).mockImplementation(async(sql: string) => ({ rows: sql.includes('AS bilder') ? [{...product,bilder:[],aktiv:true,verkauft:false,lagerbestand:1,b2c_mode:'visible'}] : [] }));
  mocks.send.mockResolvedValue({ message_id: 123 });
  expect(await broadcastProduktInKanal(product)).toEqual({ ok: true });
  expect(mocks.send).toHaveBeenCalledTimes(1);
  expect(mocks.send.mock.calls[0][2]).toContain('Цена по запросу');
  expect(mocks.query.mock.calls.find(([sql]) => sql.includes("message_id=$2, state='sent'"))?.[1].slice(0,2)).toEqual(['post', 123]);
});
it('does not resend an already tracked publication', async () => {
  mocks.query.mockResolvedValueOnce({ rows: [{ access_token: 'test' }] }).mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ state: 'sent' }] });
  expect(await broadcastProduktInKanal(product)).toEqual({ ok: true });
  expect(mocks.send).not.toHaveBeenCalled();
});
it('keeps uncertain sends for manual reconciliation instead of resending', async () => {
  mocks.query.mockResolvedValueOnce({ rows: [{ access_token: 'test' }] }).mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ state: 'uncertain' }] });
  expect((await broadcastProduktInKanal(product)).ok).toBe(false);
  expect(mocks.send).not.toHaveBeenCalled();
});
it('persists the exact original content and uses product UUID bot links', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  mocks.query.mockResolvedValueOnce({ rows: [{ access_token: 'test', username: '@galerie_bot' }] }).mockResolvedValueOnce({ rows: [{ id: 'post', produkt_id: id }] }).mockImplementation(async(sql: string) => ({ rows: sql.includes('AS bilder') ? [{...product,bilder:[],aktiv:true,verkauft:false,lagerbestand:1,b2c_mode:'visible'}] : [] }));
  mocks.send.mockResolvedValue({ message_id: 123 });
  expect((await broadcastProduktInKanal(product)).ok).toBe(true);
  expect(mocks.query.mock.calls[1][1].slice(2)).toEqual([mocks.send.mock.calls[0][2], 'text']);
  expect(mocks.send.mock.calls[0][3].reply_markup.inline_keyboard).toEqual([
    [{ text: 'Смотреть в Galerie', url: `https://t.me/galerie_bot?startapp=item_${id}` }],
    [{ text: 'Задать вопрос', url: `https://t.me/galerie_bot?startapp=ask_${id}` }],
  ]);
});
it('falls back to the public product when username is absent', async () => {
  mocks.query.mockResolvedValueOnce({ rows: [{ access_token: 'test' }] }).mockResolvedValueOnce({ rows: [{ id: 'post', produkt_id: 'p' }] }).mockImplementation(async(sql: string) => ({ rows: sql.includes('AS bilder') ? [{...product,bilder:[],aktiv:true,verkauft:false,lagerbestand:1,b2c_mode:'visible'}] : [] }));
  mocks.send.mockResolvedValue({ message_id: 123 });
  await broadcastProduktInKanal(product);
  expect(mocks.send.mock.calls[0][3].reply_markup.inline_keyboard[0][0].url).toBe('https://example.test/katalog/vase');
});
