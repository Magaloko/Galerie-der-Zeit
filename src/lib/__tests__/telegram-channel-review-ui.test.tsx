import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), load: vi.fn(), convert: vi.fn() }));
vi.mock('@/lib/auth/config', () => ({ requireAdminSession: mocks.auth }));
vi.mock('@/lib/db/telegram-channel-import', () => ({ channelDraft: mocks.load }));
vi.mock('@/lib/telegram/channel-import-review', () => ({ convertChannelDraft: mocks.convert }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('not-found'); }, redirect: (url: string) => { throw new Error(`redirect:${url}`); } }));
import Page from '@/app/(admin)/admin/produkte/kanalimporte/[id]/page';
import { createChannelShopDraft } from '@/app/(admin)/admin/produkte/kanalimporte/actions';
beforeEach(() => {
  vi.stubEnv('TELEGRAM_CHANNEL_IMPORT_ENABLED', 'true'); vi.stubEnv('TELEGRAM_CHANNEL_IMPORT_CHAT_ID', '-1001234567890'); vi.stubEnv('TELEGRAM_CHANNEL_IMPORT_ACCOUNT_ID', '7');
  mocks.auth.mockReset().mockResolvedValue({ user: { id: 'admin-id' } });
  mocks.load.mockReset().mockResolvedValue({ draft: { id: '11111111-1111-4111-8111-111111111111', chat_id: '-1001234567890', account_id: 7, group_key: 'album:123', revision: 2, produkt_id: null, changed_at: new Date(0) }, messages: [{ message_id: 1, caption: 'Ваза\n250 EUR', file_id: 'photo' }] });
  mocks.convert.mockReset().mockResolvedValue('product-id');
});
afterEach(() => vi.unstubAllEnvs());
it('shows raw source and requires explicit condition, stock and confirmation without publication', async () => {
  const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' }), searchParams: Promise.resolve({}) }));
  expect(mocks.auth).toHaveBeenCalledOnce();
  expect(html).toContain('250 EUR'); expect(html).toContain('https://t.me/c/1234567890/1');
  expect(html).toContain('name="condition"'); expect(html).toContain('name="stock"'); expect(html).toContain('name="confirmed"');
  expect(html).not.toContain('value="gut" selected');
  expect(html).toContain('Сохранить скрытый черновик');
});
it('authenticates again at mutation and redirects only to the existing product editor', async () => {
  const data = new FormData(); data.set('id', '11111111-1111-4111-8111-111111111111'); data.set('revision', '2');
  await expect(createChannelShopDraft(data)).rejects.toEqual(new Error('redirect:/admin/produkte/product-id'));
  expect(mocks.auth).toHaveBeenCalledOnce();
  expect(mocks.convert.mock.calls[0][3]).toBe('admin-id');
});
it('denies read before loading private drafts', async () => {
  mocks.auth.mockResolvedValue(null);
  await expect(Page({ params: Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' }), searchParams: Promise.resolve({}) })).rejects.toThrow('unauthorized');
  expect(mocks.load).not.toHaveBeenCalled();
  await expect(createChannelShopDraft(new FormData())).rejects.toThrow('unauthorized');
  expect(mocks.convert).not.toHaveBeenCalled();
});

it('links converted imports to the existing product editor route', async () => {
  const snapshot = await mocks.load();
  mocks.load.mockResolvedValue({ ...snapshot, draft: { ...snapshot.draft, produkt_id: 'product-id', reviewed_revision: 2 } });
  const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' }), searchParams: Promise.resolve({}) }));
  expect(html).toContain('href="/admin/produkte/product-id"');
});

it('does not read import tables while disabled before migration119', async () => {
  vi.stubEnv('TELEGRAM_CHANNEL_IMPORT_ENABLED', 'false');
  const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' }), searchParams: Promise.resolve({}) }));
  expect(html).toContain('Импорт пока отключён');
  expect(mocks.load).not.toHaveBeenCalled();
});
