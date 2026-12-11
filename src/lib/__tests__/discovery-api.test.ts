import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const m = vi.hoisted(() => ({ list: vi.fn(), gallery: vi.fn() }));
vi.mock('@/lib/db/produkte-public', () => ({ katalogProdukte: m.list }));
vi.mock('@/lib/db/discovery', () => ({ discoveryGallery: m.gallery }));
import { GET } from '@/app/api/telegram/discover/route';
const product = { id: 'p', slug: 'watch', name: 'Часы', preis: 750000, originalpreis: null, b2c_mode: 'visible', lagerbestand: 2, aktiv: true, verkauft: false, reserviert: false, waehrung: 'KZT' };
beforeEach(() => { vi.resetAllMocks(); m.list.mockResolvedValue({ items: [product], gesamt: 45, seite: 2, seiten: 3 }); });
it('always requests public available products and preserves filters through later pages', async () => {
  const response = await GET(new NextRequest('https://example.test/api/telegram/discover?kat=uhren&seite=2&q=Cartier&min=100&material=Gold&sale=1'));
  expect(response.status).toBe(200);
  expect(m.list).toHaveBeenCalledWith(expect.objectContaining({ seite: 2, limit: 20, kategorie: 'uhren', suche: 'Cartier', min_preis: 100, material: 'Gold', nur_reduziert: true, nur_verfuegbar: true }));
  expect(await response.json()).toMatchObject({ page: 2, hasMore: true, total: 45 });
  expect(response.headers.get('Cache-Control')).toContain('no-store');
});
it('whitelists public data even when the data source contains private fields or exact stock', async () => {
  m.list.mockResolvedValue({ items: [{ ...product, b2c_mode: 'teaser', einkaufspreis: 50, meta: { private: 'secret' } }], gesamt: 1, seite: 1, seiten: 1 });
  const response = await GET(new NextRequest('https://example.test/api/telegram/discover?kat=uhren'));
  const text = JSON.stringify(await response.json());
  expect(text).not.toMatch(/750000|einkaufspreis|secret|lagerbestand/);
});
it.each(['', '?kat=uhren&seite=-1', '?kat=uhren&min=bad', '?kat=uhren&seite=999999999'])('rejects invalid list query %s before database access', async query => {
  const response = await GET(new NextRequest('https://example.test/api/telegram/discover' + query));
  expect(response.status).toBe(400); expect(m.list).not.toHaveBeenCalled();
});
it('returns no gallery for a product that is no longer public and available', async () => {
  m.gallery.mockResolvedValue(null);
  expect((await GET(new NextRequest('https://example.test/api/telegram/discover?slug=hidden'))).status).toBe(404);
});
it('reports failures instead of presenting an empty completed round', async () => {
  m.list.mockRejectedValue(new Error('database unavailable'));
  expect((await GET(new NextRequest('https://example.test/api/telegram/discover?kat=uhren'))).status).toBe(503);
});
