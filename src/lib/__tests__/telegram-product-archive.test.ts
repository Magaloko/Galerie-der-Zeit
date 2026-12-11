import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@/lib/db', () => ({ withTransaction: (fn: (c: unknown) => unknown) => fn({ query: m.query }) }));
import { setTelegramProductArchived } from '@/lib/telegram/product-archive';
beforeEach(() => {
  m.query.mockReset();
  m.query.mockImplementation(async (sql: string) => ({ rows: sql.includes('SELECT name') ? [{ name: 'Ваза' }] : [], rowCount: 1 }));
});
it('archives by locking the product and changing only visibility and archive metadata', async () => {
  await setTelegramProductArchived('p','Ваза',true,'admin');
  expect(m.query.mock.calls[0][0]).toContain('FOR UPDATE');
  const update = m.query.mock.calls[1];
  expect(update[0]).toContain('admin_archived_at');
  expect(update[0]).toContain('admin_archived_by');
  expect(update[0]).toContain("aktiv=false, b2c_mode='hidden'");
  expect(update[0]).not.toMatch(/(?:DELETE|UPDATE sebo.orders|lagerbestand\s*=|verkauft\s*=|preis\s*=)/);
  expect(update[1]).toEqual(['p','admin']);
});
it('restores to a hidden draft without publishing or changing order relationships', async () => {
  await setTelegramProductArchived('p','Ваза',false,'admin');
  expect(m.query.mock.calls[1][0]).toContain("-'admin_archived_at'");
  expect(m.query.mock.calls[1][0]).toContain("aktiv=false, b2c_mode='hidden'");
});
it('rejects a changed product name without an update', async () => {
  m.query.mockResolvedValue({ rows: [{ name: 'Другая ваза' }] });
  await expect(setTelegramProductArchived('p','Ваза',true,'admin')).rejects.toThrow('Название');
  expect(m.query).toHaveBeenCalledOnce();
});
it('does not report success when the selected product was deleted', async () => {
  m.query.mockResolvedValue({ rows: [] });
  await expect(setTelegramProductArchived('p','Ваза',true,'admin')).rejects.toThrow('не найден');
});
