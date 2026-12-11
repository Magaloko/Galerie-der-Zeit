import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@/lib/db', () => ({ withTransaction: (fn: (c: unknown) => unknown) => fn({ query: m.query }) }));
import { deleteTelegramProduct } from '@/lib/telegram/product-delete';
beforeEach(() => {
  m.query.mockReset();
  m.query.mockImplementation(async (sql: string) => {
    if (sql.includes('FROM sebo.produkte')) return { rows: [{ name: 'Ваза', verkauft: false, reserved: false }] };
    return { rows: [], rowCount: 1 };
  });
});
it('locks and verifies the saved name before deleting', async () => {
  await deleteTelegramProduct('id', 'Ваза');
  expect(m.query.mock.calls[0][0]).toContain('FOR UPDATE');
  expect(m.query.mock.calls.at(-1)?.[0]).toContain('DELETE FROM sebo.produkte');
});
it.each([
  [{ name: 'Другая ваза' }, 'Название'],
  [{ name: 'Ваза', verkauft: true }, 'продан'],
  [{ name: 'Ваза', reserved: true }, 'резерв'],
])('blocks unsafe removal: %j', async (product, error) => {
  m.query.mockResolvedValue({ rows: [product] });
  await expect(deleteTelegramProduct('id', 'Ваза')).rejects.toThrow(error);
  expect(m.query.mock.calls.some(([s]) => s.startsWith('DELETE'))).toBe(false);
});
it.each(['order_items', 'draft_order_items', 'telegram_product_posts', 'vip_previews', 'tg_photo_receipts'])('blocks linked records in %s', async table => {
  const base = m.query.getMockImplementation()!;
  m.query.mockImplementation(async (sql: string) => sql.includes(`sebo.${table}`) ? { rows: [{ id: 'linked' }] } : base(sql));
  await expect(deleteTelegramProduct('id', 'Ваза')).rejects.toThrow();
  expect(m.query.mock.calls.some(([s]) => s.startsWith('DELETE'))).toBe(false);
});
it('treats an already deleted product as success', async () => {
  m.query.mockResolvedValue({ rows: [] });
  await expect(deleteTelegramProduct('id', 'Ваза')).resolves.toBeUndefined();
  expect(m.query).toHaveBeenCalledTimes(1);
});

it('allows removal linked only to cancelled unpaid orders with complete item snapshots', async () => {
  const base = m.query.getMockImplementation()!;
  m.query.mockImplementation(async (sql: string) => sql.includes('sebo.order_items') ? { rows: [{ id: 'order', order_number: 12, status: 'cancelled', unpaid: true, snapshot_complete: true }] } : base(sql));
  await expect(deleteTelegramProduct('id', 'Ваза')).resolves.toBeUndefined();
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('DELETE FROM sebo.produkte'))).toBe(true);
  expect(m.query.mock.calls.some(([sql]) => /DELETE FROM sebo.order/.test(sql))).toBe(false);
});

it('checks all provider evidence under the locked order query before allowing removal', async () => {
  await deleteTelegramProduct('id', 'Ваза');
  const sql = m.query.mock.calls.find(([statement]) => statement.includes('FROM sebo.orders o'))![0];
  expect(sql).toContain('o.payment_method IS NULL');
  expect(sql).toContain('o.payment_reference IS NULL');
  expect(sql).toMatch(/COALESCE\(o\.payment_meta,\s*'\{\}'::jsonb\)\s*=\s*'\{\}'::jsonb/);
  expect(sql).toMatch(/NOT EXISTS\(SELECT 1 FROM sebo\.payment_provider_records \w+ WHERE \w+\.order_id=o\.id\)/);
  expect(sql).toContain('FOR UPDATE OF o');
});

it('describes payment evidence without claiming that a charge occurred', async () => {
  const base = m.query.getMockImplementation()!;
  m.query.mockImplementation(async (sql: string) => sql.includes('FROM sebo.orders o')
    ? { rows: [{ id: 'order', order_number: 12, status: 'cancelled', unpaid: false, snapshot_complete: true }] }
    : base(sql));
  await expect(deleteTelegramProduct('id', 'Ваза')).rejects.toThrow('платёжные данные');
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('DELETE'))).toBe(false);
});

it.each([
  { status: 'pending', unpaid: true, snapshot_complete: true },
  { status: 'cancelled', unpaid: false, snapshot_complete: true },
  { status: 'cancelled', unpaid: true, snapshot_complete: false },
])('preserves an unsafe order relationship and returns a resolution: %j', async order => {
  const base = m.query.getMockImplementation()!;
  m.query.mockImplementation(async (sql: string) => sql.includes('sebo.order_items') ? { rows: [{ id: 'order', order_number: 12, ...order }] } : base(sql));
  await expect(deleteTelegramProduct('id', 'Ваза')).rejects.toMatchObject({ resolution: { kind: 'orders', orders: [expect.objectContaining({ id: 'order', order_number: 12 })] } });
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('DELETE'))).toBe(false);
});
