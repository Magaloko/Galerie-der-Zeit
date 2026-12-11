// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
const m = vi.hoisted(() => ({ fetch: vi.fn(), inquiry: vi.fn() }));
vi.mock('next/link', () => ({ default: ({ href, ...props }: React.ComponentProps<'a'>) => <a href={href} {...props} /> }));
vi.mock('@/app/(telegram)/tg/discovery-inquiry', () => ({ DiscoveryInquiry: ({ product, onClose }: { product: { id: string; name: string }; onClose: () => void }) => {
  m.inquiry(product); return <div role="dialog" aria-label="Вопрос о товаре"><span>{product.name}</span><button onClick={onClose}>Закрыть вопрос</button></div>;
} }));
import { DiscoveryDeck } from '@/app/(telegram)/tg/discovery-deck';
const products = [1, 2].map(i => ({ id: 'p' + i, slug: 'product-' + i, name: 'Товар ' + i, category: 'Часы', price: i * 100, currency: 'EUR', photo: '/uploads/' + i + '.jpg', condition: 'gut', era: null, location: 'unknown' }));
let number = 0;
const response = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });
beforeEach(() => {
  vi.resetAllMocks(); vi.stubGlobal('fetch', m.fetch);
  m.fetch.mockImplementation(async (url: string, options?: RequestInit) => {
    if (url.includes('slug=')) return response({ product: products.find(p => url.includes(p.slug)), images: ['/uploads/first.jpg', '/uploads/second.jpg'] });
    if (url.includes('/api/telegram/discover')) return response({ items: products, page: 1, hasMore: false, total: 2 });
    if (options?.method === 'POST') return response({ ids: ['p1'], added: true });
    return response({ ids: [] });
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function deck(query = 'kat=uhren&test=' + number++) { return render(<DiscoveryDeck query={query} onGrid={vi.fn()} onCategories={vi.fn()} />); }
async function ready() { await screen.findByRole('heading', { name: 'Товар 1' }); }
it('skips only within the round and undo restores the same item without touching the wishlist', async () => {
  deck(); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Дальше' }));
  await screen.findByRole('heading', { name: 'Товар 2' });
  fireEvent.click(screen.getByRole('button', { name: 'Назад на карточку' })); await ready();
  expect(m.fetch.mock.calls.some(([, opts]) => opts?.method === 'POST' || opts?.method === 'DELETE')).toBe(false);
});
it('saves with an idempotent add request and advances only after success', async () => {
  deck(); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Запомнить' }));
  await screen.findByRole('heading', { name: 'Товар 2' });
  expect(m.fetch).toHaveBeenCalledWith('/api/wunschliste', expect.objectContaining({ method: 'POST', body: JSON.stringify({ produkt_id: 'p1' }) }));
});
it('keeps the current card on a failed save', async () => {
  const original = m.fetch.getMockImplementation()!;
  m.fetch.mockImplementation((url, opts) => opts?.method === 'POST' ? Promise.resolve(response({ error: 'Не удалось сохранить' }, 503)) : original(url, opts));
  deck(); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Запомнить' }));
  await screen.findByRole('alert'); expect(screen.getByRole('heading', { name: 'Товар 1' })).toBeVisible();
});
it.each([true, false])('undo removes only a newly inserted favourite (%s)', async added => {
  const original = m.fetch.getMockImplementation()!;
  m.fetch.mockImplementation((url, opts) => opts?.method === 'POST' ? Promise.resolve(response({ ids: ['p1'], added })) : original(url, opts));
  deck(); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Запомнить' }));
  await screen.findByRole('heading', { name: 'Товар 2' });
  fireEvent.click(screen.getByRole('button', { name: 'Назад на карточку' })); await ready();
  expect(m.fetch.mock.calls.some(([, opts]) => opts?.method === 'DELETE')).toBe(added);
});
it('opens a product-bound inquiry without sending a message or advancing', async () => {
  deck(); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Спросить' }));
  expect(await screen.findByRole('dialog')).toBeVisible(); expect(m.inquiry).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', name: 'Товар 1' }));
  expect(m.fetch.mock.calls.some(([url]) => url.includes('/kontakt'))).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Закрыть вопрос' })); expect(screen.getByRole('heading', { name: 'Товар 1' })).toBeVisible();
});
it('browses photos without making a product decision', async () => {
  deck(); await ready(); await screen.findByText('1 / 2');
  fireEvent.click(screen.getByRole('button', { name: 'Следующее фото' }));
  expect(screen.getByText('2 / 2')).toBeVisible(); expect(screen.getByRole('heading', { name: 'Товар 1' })).toBeVisible();
});
it('loads subsequent pages and never claims completion after a failed page', async () => {
  const original = m.fetch.getMockImplementation()!;
  let retried = false;
  m.fetch.mockImplementation((url, opts) => {
    if (url.includes('/discover') && !url.includes('slug=')) {
      if (url.includes('seite=2')) return Promise.resolve(retried ? response({ items: [products[1]], page: 2, total: 2, hasMore: false }) : response({ error: 'Загрузка не удалась' }, 503));
      return Promise.resolve(response({ items: [products[0]], page: 1, total: 2, hasMore: true }));
    }
    return original(url, opts);
  });
  deck(); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Дальше' }));
  await screen.findByRole('alert'); expect(screen.queryByText('Подборка просмотрена')).not.toBeInTheDocument();
  retried = true; fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку' }));
  await screen.findByRole('heading', { name: 'Товар 2' });
  fireEvent.click(screen.getByRole('button', { name: 'Дальше' })); await ready();
});
it('blocks save and inquiry when the fresh gallery reports an unavailable item', async () => {
  const original = m.fetch.getMockImplementation()!;
  m.fetch.mockImplementation((url, opts) => url.includes('slug=') ? Promise.resolve(response({}, 404)) : original(url, opts));
  deck(); await ready(); await screen.findByText('Товар больше недоступен');
  expect(screen.getByRole('button', { name: 'Запомнить' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Спросить' })).toBeDisabled();
});
it('keeps page retry reachable after a failed page followed by undo and skip', async () => {
  const original = m.fetch.getMockImplementation()!;
  m.fetch.mockImplementation((url, opts) => url.includes('/discover') && !url.includes('slug=')
    ? Promise.resolve(url.includes('seite=2') ? response({ error: 'Ошибка следующей страницы' }, 503) : response({ items: [products[0]], page: 1, total: 2, hasMore: true }))
    : original(url, opts));
  deck(); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Дальше' }));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Назад на карточку' })); await ready();
  fireEvent.click(screen.getByRole('button', { name: 'Дальше' }));
  expect(screen.getByRole('button', { name: 'Повторить загрузку' })).toBeVisible();
});
it.each([[-110, 0, 'skip'], [110, 0, 'save'], [0, -110, 'ask']])('handles the actual pointer gesture %s/%s as %s', async (dx, dy, kind) => {
  deck(); await ready();
  const image = screen.getByAltText('Товар 1 — фото 1');
  function pointer(name: string, x: number, y: number) {
    const event = new Event(name, { bubbles: true });
    Object.assign(event, { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', button: 0 });
    fireEvent(image, event);
  }
  pointer('pointerdown', 150, 150); pointer('pointermove', 150 + Number(dx), 150 + Number(dy)); pointer('pointerup', 150 + Number(dx), 150 + Number(dy));
  if (kind === 'ask') expect(await screen.findByRole('dialog')).toBeVisible();
  else await screen.findByRole('heading', { name: 'Товар 2' });
  expect(m.fetch.mock.calls.some(([, opts]) => opts?.method === 'POST')).toBe(kind === 'save');
});
it('retains round position when returning from the grid or product detail in the same session', async () => {
  const query = 'kat=uhren&test=' + number++;
  const view = deck(query); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Дальше' }));
  await screen.findByRole('heading', { name: 'Товар 2' }); view.unmount();
  deck(query); expect(await screen.findByRole('heading', { name: 'Товар 2' })).toBeVisible();
});
it('shares a pending save and its result with a same-query remount without skipping the next item', async () => {
  const original = m.fetch.getMockImplementation()!;
  let resolve!: (value: unknown) => void;
  const pending = new Promise(done => { resolve = done; });
  m.fetch.mockImplementation((url, opts) => opts?.method === 'POST' ? pending : original(url, opts));
  const query = 'kat=uhren&test=' + number++;
  const first = deck(query); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Запомнить' })); first.unmount();
  deck(query); await ready();
  expect(screen.getByRole('button', { name: 'Запомнить' })).toBeDisabled();
  resolve(response({ added: true, ids: ['p1'] }));
  await screen.findByRole('heading', { name: 'Товар 2' });
  fireEvent.click(screen.getByRole('button', { name: 'Дальше' }));
  await ready();
  expect(screen.getByText('Просмотрено: 2 · В подборке: 2')).toBeVisible();
});
it('falls back to the known main image and offers retry when a full-size photo fails', async () => {
  deck(); await ready(); await screen.findByText('1 / 2');
  fireEvent.error(screen.getByAltText('Товар 1 — фото 1'));
  expect(screen.getByAltText('Товар 1 — фото 1')).toHaveAttribute('src', '/uploads/1.jpg');
  expect(screen.getByRole('button', { name: 'Повторить фото' })).toBeVisible();
});

it('loops from the final product to the first and undo crosses that boundary without wishlist writes', async () => {
  deck(); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Дальше' }));
  await screen.findByRole('heading', { name: 'Товар 2' });
  fireEvent.click(screen.getByRole('button', { name: 'Дальше' })); await ready();
  expect(screen.queryByText('Подборка просмотрена')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Назад на карточку' }));
  await screen.findByRole('heading', { name: 'Товар 2' });
  expect(m.fetch.mock.calls.some(([, options]) => options?.method)).toBe(false);
});
it('keeps a single product reachable after saving without saving it again automatically', async () => {
  const original=m.fetch.getMockImplementation()!;
  m.fetch.mockImplementation((url,opts)=>url.includes('/discover')&&!url.includes('slug=')?Promise.resolve(response({items:[products[0]],page:1,total:1,hasMore:false})):original(url,opts));
  deck(); await ready(); fireEvent.click(screen.getByRole('button',{name:'Запомнить'}));
  await waitFor(()=>expect(screen.getByText('Просмотрено: 1 · В подборке: 1')).toBeVisible());
  expect(screen.getByRole('heading',{name:'Товар 1'})).toBeVisible();
  expect(m.fetch.mock.calls.filter(([,options])=>options?.method==='POST')).toHaveLength(1);
});
