import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ query: vi.fn(), send: vi.fn(), token: vi.fn(), inTransaction: false }));
vi.mock('@/lib/db', () => ({ query: m.query, withTransaction: async (fn: (c: unknown) => unknown) => {
  m.inTransaction = true; try { return await fn({ query: m.query }); } finally { m.inTransaction = false; }
} }));
vi.mock('@/lib/telegram/neuheiten', () => ({ loadBroadcastBotToken: m.token }));
vi.mock('@/lib/telegram/channel-photos', async importOriginal => ({ ...await importOriginal<object>(), sendChannelPhotos: m.send }));
import { appendChannelGallery } from '@/lib/telegram/product-channel-gallery';
let post: Record<string, unknown>, product: Record<string, unknown>;
beforeEach(() => {
  vi.resetAllMocks(); m.inTransaction = false;
  product = { aktiv: true, verkauft: false, lagerbestand: 1, b2c_mode: 'visible', bilder: ['a', 'b', 'c'] };
  post = { id: 'post', chat_id: '@galerie', message_id: 10, state: 'sent', content_kind: 'album', media_sync_state: 'idle', media_messages: [{ message_id: 1, url: 'a' }, { message_id: 2, url: 'b' }] };
  m.query.mockImplementation(async (sql: string, args: unknown[]) => {
    if (sql.includes("media_sync_state='sending'")) post.media_sync_state = 'sending';
    if (sql.includes("media_sync_state='uncertain'")) post.media_sync_state = 'uncertain';
    if (sql.includes("media_sync_state='idle'")) post.media_sync_state = 'idle';
    if (sql.includes('media_messages=media_messages ||')) (post.media_messages as unknown[]).push(...JSON.parse(args[1] as string));
    return { rows: sql.includes('FROM sebo.produkte') ? [product] : sql.includes('FROM sebo.telegram_product_posts') ? [post] : [] };
  });
  m.token.mockResolvedValue('token');
  m.send.mockImplementation(async (_token, _chat, urls, checkpoint) => {
    expect(m.inTransaction).toBe(true);
    expect(post.media_sync_state).toBe('sending');
    await checkpoint(urls.map((url: string, i: number) => ({ message_id: 50 + i, url })));
  });
});
it('durably claims missing photos and checkpoints each batch under a revalidated product lock', async () => {
  expect(await appendChannelGallery('p')).toEqual({ ok: true });
  expect(m.send.mock.calls[0][2]).toEqual(['c']);
  expect(post.media_sync_state).toBe('idle');
  expect(post.media_messages).toHaveLength(3);
});
it('does not guess the message type of legacy publications', async () => {
  post.content_kind = null;
  expect((await appendChannelGallery('p')).ok).toBe(false);
  expect(m.send).not.toHaveBeenCalled();
});
it('rechecks eligibility between the durable claim and the actual send', async () => {
  const original = m.query.getMockImplementation()!;
  m.query.mockImplementation(async (sql, args) => {
    const result = await original(sql, args);
    if (sql.includes("media_sync_state='sending'")) product.aktiv = false;
    return result;
  });
  expect((await appendChannelGallery('p')).ok).toBe(true);
  expect(m.send).not.toHaveBeenCalled();
});
it('extends old photo posts without posting their main photo a second time', async () => {
  post.content_kind = 'photo'; post.media_messages = [];
  await appendChannelGallery('p');
  expect(m.send.mock.calls[0][2]).toEqual(['b', 'c']);
});
it.each(['sending', 'uncertain'])('blocks another send while media state is %s', async state => {
  post.media_sync_state = state;
  expect((await appendChannelGallery('p')).ok).toBe(false);
  expect(m.send).not.toHaveBeenCalled();
});
it('keeps an ambiguous send blocked instead of duplicating photos on retry', async () => {
  m.send.mockRejectedValue(new Error('timeout'));
  expect((await appendChannelGallery('p')).ok).toBe(false);
  expect(post.media_sync_state).toBe('uncertain');
  expect((await appendChannelGallery('p')).ok).toBe(false);
  expect(m.send).toHaveBeenCalledOnce();
});
it('never sends new private photos of a hidden product', async () => {
  product.aktiv = false;
  expect((await appendChannelGallery('p')).ok).toBe(true);
  expect(m.send).not.toHaveBeenCalled();
});
