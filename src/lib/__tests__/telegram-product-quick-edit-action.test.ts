import { beforeEach, expect, it, vi } from 'vitest';
import type { Produktbild } from '@/types/produkt';

const m = vi.hoisted(() => ({ auth: vi.fn(), update: vi.fn(), product: vi.fn(), images: vi.fn(), main: vi.fn(), sync: vi.fn(), cache: vi.fn(), path: vi.fn(), upload: vi.fn() }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: m.auth }));
vi.mock('@/lib/db/produkte', () => ({ produktAktualisieren: m.update, produktById: m.product }));
vi.mock('@/lib/db/bilder', () => ({ bilderFuerProdukt: m.images, hauptbildSetzen: m.main }));
vi.mock('@/lib/telegram/product-channel-sync', () => ({ synchronizeProductChannel: m.sync }));
vi.mock('@/lib/cache/public-catalog', () => ({ revalidatePublicCatalogCache: m.cache }));
vi.mock('next/cache', () => ({ revalidatePath: m.path }));
vi.mock('@/app/(telegram)/tg/admin/actions', () => ({ produktBildUploadAction: m.upload }));
import { saveProductQuickEditAction, loadProductQuickImagesAction, setProductQuickMainImageAction, uploadProductQuickImageAction } from '@/app/(telegram)/tg/admin/produkte/quick-edit-action';

const id = '11111111-1111-4111-8111-111111111111';
const bildId = '22222222-2222-4222-8222-222222222222';
const input = { id, name: '  Ваза  ', preis: 15000, versandstandort: 'almaty' as const };
const image: Produktbild = { id: bildId, produkt_id: id, url: '/uploads/vase.webp', url_thumb: null, url_medium: null, url_large: null, format: 'webp', alt_text: null, sortierung: 0, ist_hauptbild: false, breite: 800, hoehe: 600, dateigroesse: 5000, erstellt_am: '2026-11-22' };
beforeEach(() => {
  vi.resetAllMocks();
  m.auth.mockResolvedValue({ id: 'admin' });
  m.update.mockResolvedValue({ id, slug: 'vase' });
  m.product.mockResolvedValue({ id, slug: 'vase' });
  m.images.mockResolvedValue([image]);
  m.sync.mockResolvedValue({ ok: true, posted: false });
});

it('checks fresh administrator access on every entry point before reading or writing product data', async () => {
  m.auth.mockResolvedValue(null);
  expect((await saveProductQuickEditAction(input)).ok).toBe(false);
  expect((await loadProductQuickImagesAction(id)).ok).toBe(false);
  expect((await setProductQuickMainImageAction({ id, bildId })).ok).toBe(false);
  expect(m.auth).toHaveBeenCalledTimes(3);
  for (const method of [m.update, m.product, m.images, m.main, m.sync]) expect(method).not.toHaveBeenCalled();
});

it.each([{ id: 'invalid' }, { name: ' a ' }, { name: 'x'.repeat(301) }, { preis: 0 }, { preis: -1 }, { preis: NaN }, { preis: Infinity }, { preis: '10' }, { preis: 15.001 }, { versandstandort: 'vienna' }, { aktiv: true }, { b2c_mode: 'visible' }, { verkauft: true }, { meta: {} }, { publish: true }])('rejects malformed and unexpected quick-edit fields %j', async bad => {
  expect((await saveProductQuickEditAction({ ...input, ...bad } as never)).ok).toBe(false);
  expect(m.update).not.toHaveBeenCalled();
  expect(m.sync).not.toHaveBeenCalled();
});

it.each([0.29, 15000.01])('accepts two-decimal currency amounts without floating point rejection: %s', async preis => {
  expect(await saveProductQuickEditAction({ ...input, preis })).toEqual({ ok: true });
  expect(m.update).toHaveBeenCalledWith(id, { name: 'Ваза', preis, versandstandort: 'almaty' });
});

it.each(['unknown', 'almaty', 'austria'] as const)('saves only normalized editable fields with location %s and never requests a new channel post', async versandstandort => {
  expect(await saveProductQuickEditAction({ ...input, versandstandort })).toEqual({ ok: true });
  expect(m.update).toHaveBeenCalledWith(id, { name: 'Ваза', preis: 15000, versandstandort });
  expect(m.sync).toHaveBeenCalledWith(id, false);
  expect(m.cache).toHaveBeenCalled();
  expect(m.path).toHaveBeenCalledWith('/tg/admin/produkte');
  expect(m.path).toHaveBeenCalledWith(`/tg/admin/produkte/${id}`);
  expect(m.path).toHaveBeenCalledWith('/admin/produkte');
});

it('reports a missing product without attempting channel synchronization', async () => {
  m.update.mockResolvedValue(null);
  expect((await saveProductQuickEditAction(input)).ok).toBe(false);
  expect(m.sync).not.toHaveBeenCalled();
});

it('keeps database failures private and never reports them as saved', async () => {
  m.update.mockRejectedValue(new Error('private postgres detail'));
  const result = await saveProductQuickEditAction(input);
  expect(result).toMatchObject({ ok: false });
  expect(JSON.stringify(result)).not.toContain('postgres');
  expect(m.sync).not.toHaveBeenCalled();
});

it('returns saved success with a channel warning when synchronization refuses the edit', async () => {
  m.sync.mockResolvedValue({ ok: false, error: 'Проверьте канал' });
  expect(await saveProductQuickEditAction(input)).toEqual({ ok: true, warning: 'Проверьте канал' });
});

it('preserves saved success and cache invalidation when synchronization throws', async () => {
  m.sync.mockRejectedValue(new Error('private Telegram error'));
  const result = await saveProductQuickEditAction(input);
  expect(result).toMatchObject({ ok: true, warning: expect.any(String) });
  expect(JSON.stringify(result)).not.toContain('private');
  expect(m.cache).toHaveBeenCalled();
});

it('loads the gallery only for a valid existing product', async () => {
  expect(await loadProductQuickImagesAction(id)).toEqual({ ok: true, bilder: [image] });
  expect(m.images).toHaveBeenCalledWith(id);
  m.images.mockClear();
  m.product.mockResolvedValue(null);
  expect((await loadProductQuickImagesAction(id)).ok).toBe(false);
  expect((await loadProductQuickImagesAction('bad-id')).ok).toBe(false);
  expect(m.images).not.toHaveBeenCalled();
});

it('does not expose gallery database failures', async () => {
  m.images.mockRejectedValue(new Error('private image database detail'));
  const result = await loadProductQuickImagesAction(id);
  expect(result).toMatchObject({ ok: false });
  expect(JSON.stringify(result)).not.toContain('private');
});

it.each([{ bildId: 'invalid' }, { id: 'invalid' }, { url: 'https://untrusted.example/image.jpg' }])('rejects invalid main-image requests %j', async bad => {
  expect((await setProductQuickMainImageAction({ id, bildId, ...bad } as never)).ok).toBe(false);
  expect(m.main).not.toHaveBeenCalled();
});

it('uses the transactional ownership and URL lookup rather than accepting a client image URL', async () => {
  expect(await setProductQuickMainImageAction({ id, bildId })).toEqual({ ok: true });
  expect(m.main).toHaveBeenCalledWith(bildId, id);
  expect(m.update).not.toHaveBeenCalled();
  expect(m.sync).toHaveBeenCalledWith(id, false);
  expect(m.cache).toHaveBeenCalled();
});

it('rejects missing products and foreign images before any channel edit', async () => {
  m.product.mockResolvedValue(null);
  expect((await setProductQuickMainImageAction({ id, bildId })).ok).toBe(false);
  expect(m.main).not.toHaveBeenCalled();
  m.product.mockResolvedValue({ id });
  m.main.mockRejectedValue(new Error('Фото не принадлежит товару'));
  expect((await setProductQuickMainImageAction({ id, bildId })).ok).toBe(false);
  expect(m.sync).not.toHaveBeenCalled();
});

it('returns a warning after a saved main image if the channel cannot update', async () => {
  m.sync.mockResolvedValue({ ok: false, error: 'Проверьте канал' });
  expect(await setProductQuickMainImageAction({ id, bildId })).toEqual({ ok: true, warning: 'Проверьте канал' });
});

it('denies quick uploads before reading product data or calling the legacy upload', async () => {
  m.auth.mockResolvedValue(null);
  const formData = new FormData();
  formData.set('produktId', id);
  expect((await uploadProductQuickImageAction(formData)).ok).toBe(false);
  expect(m.product).not.toHaveBeenCalled();
  expect(m.upload).not.toHaveBeenCalled();
});

it.each(['', 'invalid'])('rejects invalid upload product ids before database or upload access: %s', async produktId => {
  const formData = new FormData();
  formData.set('produktId', produktId);
  expect((await uploadProductQuickImageAction(formData)).ok).toBe(false);
  expect(m.product).not.toHaveBeenCalled();
  expect(m.upload).not.toHaveBeenCalled();
});

it('rejects quick uploads for products that no longer exist', async () => {
  m.product.mockResolvedValue(null);
  const formData = new FormData();
  formData.set('produktId', id);
  expect((await uploadProductQuickImageAction(formData)).ok).toBe(false);
  expect(m.upload).not.toHaveBeenCalled();
});

it('delegates an authenticated existing-product upload and preserves the image and channel warning', async () => {
  const formData = new FormData();
  formData.set('produktId', id);
  const result = { ok: true, bild: image, warning: 'Проверьте канал' };
  m.upload.mockResolvedValue(result);
  expect(await uploadProductQuickImageAction(formData)).toEqual(result);
  expect(m.auth).toHaveBeenCalledTimes(1);
  expect(m.product).toHaveBeenCalledWith(id);
  expect(m.upload).toHaveBeenCalledWith(formData);
});

it('preserves legacy upload validation failures', async () => {
  const formData = new FormData();
  formData.set('produktId', id);
  m.upload.mockResolvedValue({ ok: false, error: 'Нет файла' });
  expect(await uploadProductQuickImageAction(formData)).toEqual({ ok: false, error: 'Нет файла' });
});

it('keeps product lookup failures private and does not upload', async () => {
  const formData = new FormData();
  formData.set('produktId', id);
  m.product.mockRejectedValue(new Error('private DB detail'));
  const result = await uploadProductQuickImageAction(formData);
  expect(result).toMatchObject({ ok: false });
  expect(JSON.stringify(result)).not.toContain('private');
  expect(m.upload).not.toHaveBeenCalled();
});
