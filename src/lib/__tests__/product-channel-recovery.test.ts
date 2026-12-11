import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@/lib/db', () => ({ query: m.query, withTransaction: (fn: (c: unknown) => unknown) => fn({ query: m.query }) }));
import { clearConfirmedProductChannelPosts } from '@/lib/telegram/product-channel-recovery';
const input = { id: 'product', name: 'Ваза', postIds: ['old'], intent: 'publish' as const, actorId: 'admin' };
let posts: Record<string, unknown>[];
let product: Record<string, unknown>;
beforeEach(() => {
  posts = [{ id: 'old', chat_id: '@test', message_id: 7, state: 'uncertain', media_sync_state: 'uncertain', media_messages: [{ message_id: 6, url: 'https://example.test/photo' }] }];
  product = { name: 'Ваза', aktiv: true, b2c_mode: 'visible', verkauft: false, lagerbestand: 1, preis: 200, kategorie_id: 1, image_count: 1, pending_photos: 0 };
  m.query.mockReset();
  m.query.mockImplementation(async (sql: string) => {
    if (sql.includes('FROM sebo.produkte p')) return { rows: [product] };
    if (sql.includes('SELECT') && sql.includes('telegram_product_posts')) return { rows: posts };
    if (sql.startsWith('DELETE')) posts = [];
    return { rows: [], rowCount: 1 };
  });
});
it('archives full old receipts atomically before deleting only their exact IDs', async () => {
  await clearConfirmedProductChannelPosts(input);
  expect(m.query.mock.calls[0][0]).toContain('FOR UPDATE');
  const archive = m.query.mock.calls.find(([sql]) => sql.includes('INSERT INTO sebo.audit_log'))!;
  expect(JSON.parse(archive[1][2]).posts[0].media_messages[0].message_id).toBe(6);
  const deletion = m.query.mock.calls.find(([sql]) => sql.startsWith('DELETE'))!;
  expect(deletion[0]).toContain('id=ANY($2::uuid[])');
  expect(deletion[1]).toEqual(['product', ['old']]);
  expect(m.query.mock.calls.indexOf(archive)).toBeLessThan(m.query.mock.calls.indexOf(deletion));
});
it('rejects a repeated confirmation before a fresh publication exists', async () => {
  await clearConfirmedProductChannelPosts(input);
  m.query.mockClear();
  await expect(clearConfirmedProductChannelPosts(input)).rejects.toThrow('изменились');
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('DELETE'))).toBe(false);
});
it('preserves a new publication on a retry with old IDs', async () => {
  posts[0].id = 'new';
  await expect(clearConfirmedProductChannelPosts(input)).rejects.toThrow('изменились');
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('DELETE'))).toBe(false);
});
it.each([{ state: 'pending' }, { media_sync_state: 'sending' }, { state: 'removed' }])('blocks in-flight or unsupported rows %j', async changes => {
  Object.assign(posts[0], changes);
  await expect(clearConfirmedProductChannelPosts(input)).rejects.toThrow();
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('DELETE'))).toBe(false);
});
it.each([{ name: 'Другая' }, { aktiv: false }, { archived_at: '2026-11-21' }, { b2c_mode: 'hidden' }, { verkauft: true }, { lagerbestand: 0 }, { preis: 1 }, { image_count: 0 }, { kategorie_id: null }, { pending_photos: 1 }])('preserves ledger if publication cannot be validated %j', async changes => {
  Object.assign(product, changes);
  await expect(clearConfirmedProductChannelPosts(input)).rejects.toThrow();
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('DELETE'))).toBe(false);
});
it('does not clear receipts when archival fails', async () => {
  const execute = m.query.getMockImplementation()!;
  m.query.mockImplementation(async (sql, params) => {
    if (sql.includes('INSERT INTO sebo.audit_log')) throw new Error('archive unavailable');
    return execute(sql, params);
  });
  await expect(clearConfirmedProductChannelPosts(input)).rejects.toThrow('archive unavailable');
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('DELETE'))).toBe(false);
});
it.each([{ preis: Number.NaN }, { kategorie_id: -1 }, { name: 'Новый товар (черновик)' }])('uses the reviewed publication requirements %j', async changes => {
  Object.assign(product, changes);
  await expect(clearConfirmedProductChannelPosts({ ...input, name: product.name as string })).rejects.toThrow();
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('DELETE'))).toBe(false);
});
