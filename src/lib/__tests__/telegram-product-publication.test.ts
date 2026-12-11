import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ query: vi.fn(), events: [] as string[] }));
vi.mock('@/lib/db', () => ({ withTransaction: async (fn: (c: unknown) => unknown) => {
 m.events.push('begin');
 try { const result = await fn({ query: m.query }); m.events.push('commit'); return result; }
 catch (err) { m.events.push('rollback'); throw err; }
} }));
import { publishReviewedTelegramProduct } from '@/lib/telegram/product-publication';
const imageA = '11111111-1111-4111-8111-111111111111';
const imageB = '22222222-2222-4222-8222-222222222222';
beforeEach(() => {
 m.events.length = 0;
 m.query.mockReset();
 m.query.mockImplementation(async (sql: string) => {
  m.events.push(sql);
  if (sql.includes('FROM sebo.produkte')) return { rows: [{ name: 'Ваза', preis: '250', kategorie_id: 3 }] };
  if (sql.includes('FROM sebo.produktbilder')) return { rows: [{ id: imageA }, { id: imageB }] };
  return { rows: [] };
 });
});
it('locks the product before checking saved data, photos and pending receipts, then publishes atomically', async () => {
 await publishReviewedTelegramProduct('product', [imageB, imageA]);
 expect(m.events[0]).toBe('begin');
 expect(m.events[1]).toContain('FROM sebo.produkte');
 expect(m.events[1]).toContain('FOR UPDATE');
 expect(m.events[2]).toContain('FROM sebo.produktbilder');
 expect(m.events[3]).toContain('tg_photo_receipts');
 expect(m.events[3]).toContain("status='pending'");
 expect(m.events[4]).toContain("aktiv=true, b2c_mode='visible'");
 expect(m.events[4]).not.toMatch(/verkauft\s*=|lagerbestand\s*=/);
 expect(m.events[5]).toBe('commit');
});
it('rejects a gallery that gained a photo since review without publishing', async () => {
 await expect(publishReviewedTelegramProduct('product', [imageA])).rejects.toThrow('Фото изменились');
 expect(m.query.mock.calls.some(([s]) => s.includes('UPDATE sebo.produkte'))).toBe(false);
 expect(m.events.at(-1)).toBe('rollback');
});
it('rejects substituted photo IDs even with the same photo count', async () => {
 await expect(publishReviewedTelegramProduct('product', [imageA, '33333333-3333-4333-8333-333333333333'])).rejects.toThrow('Фото изменились');
});
it('rejects duplicate review IDs', async () => {
 await expect(publishReviewedTelegramProduct('product', [imageA, imageA])).rejects.toThrow('Фото изменились');
});
it('blocks pending Telegram photos, but does not require failed receipts to complete', async () => {
 const base = m.query.getMockImplementation()!;
 m.query.mockImplementation(async (sql: string) => sql.includes('FROM sebo.tg_photo_receipts') ? { rows: [{ id: 'pending' }] } : base(sql));
 await expect(publishReviewedTelegramProduct('product', [imageA, imageB])).rejects.toThrow('обрабатываются');
 expect(m.query.mock.calls.some(([s]) => s.includes('UPDATE sebo.produkte'))).toBe(false);
});
it.each([
 { name: '', preis: 250, kategorie_id: 3, error: 'Укажите название' },
 { name: 'Ваза', preis: 'NaN', kategorie_id: 3, error: 'Укажите цену' },
 { name: 'Ваза', preis: 1, kategorie_id: 3, error: 'Укажите цену' },
 { name: 'Ваза', preis: 250, kategorie_id: null, error: 'Выберите категорию' },
])('validates authoritative saved publication fields: $error', async ({ error, ...product }) => {
 const base = m.query.getMockImplementation()!;
 m.query.mockImplementation(async (sql: string) => sql.includes('FROM sebo.produkte') ? { rows: [product] } : base(sql));
 await expect(publishReviewedTelegramProduct('product', [imageA, imageB])).rejects.toThrow(error);
 expect(m.query.mock.calls.some(([s]) => s.includes('UPDATE sebo.produkte'))).toBe(false);
});
it('rejects a deleted product', async () => {
 m.query.mockResolvedValue({ rows: [] });
 await expect(publishReviewedTelegramProduct('product', [])).rejects.toThrow('не найден');
});
it('requires explicit archive restoration before publication', async () => {
 const base=m.query.getMockImplementation()!;
 m.query.mockImplementation(async (sql:string)=>sql.includes('FROM sebo.produkte')?{rows:[{name:'Ваза',preis:250,kategorie_id:3,archived_at:'2026-11-21'}]}:base(sql));
 await expect(publishReviewedTelegramProduct('product',[imageA,imageB])).rejects.toThrow('архива');
 expect(m.query.mock.calls.some(([sql])=>sql.includes('UPDATE sebo.produkte'))).toBe(false);
});
it('rejects publication without any saved photos', async () => {
 const base = m.query.getMockImplementation()!;
 m.query.mockImplementation(async (sql: string) => sql.includes('FROM sebo.produktbilder') ? { rows: [] } : base(sql));
 await expect(publishReviewedTelegramProduct('product', [])).rejects.toThrow('Добавьте фото');
});
