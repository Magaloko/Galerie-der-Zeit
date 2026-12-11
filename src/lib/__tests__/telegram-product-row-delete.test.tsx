// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

const m = vi.hoisted(() => ({ quickSave: vi.fn(), remove: vi.fn(), archive: vi.fn(), loadRecovery: vi.fn(), recover: vi.fn(), refresh: vi.fn(), edit: vi.fn(), reserve: vi.fn(), broadcast: vi.fn(), haptic: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: m.refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, ...props }: React.ComponentProps<'a'>) => <a href={href} {...props} /> }));
vi.mock('@/app/(telegram)/tg/admin/actions', () => ({ produktSchnellEditAction: m.edit, produktReservierungTgAction: m.reserve, produktInKanalTgAction: m.broadcast }));
vi.mock('@/app/(telegram)/tg/admin/produkte/delete-action', () => ({ produktEntfernenAction: m.remove }));
vi.mock('@/app/(telegram)/tg/admin/produkte/archive-action', () => ({ produktArchivierenAction: m.archive }));
vi.mock('@/app/(telegram)/tg/admin/produkte/channel-recovery-action', () => ({ loadProductChannelRecoveryAction: m.loadRecovery, recoverProductChannelAction: m.recover }));
vi.mock('@/app/(telegram)/tg/fx', () => ({ haptic: m.haptic }));
vi.mock('@/app/(telegram)/tg/admin/produkte/quick-edit-action', () => ({ saveProductQuickEditAction: m.quickSave, loadProductQuickImagesAction: vi.fn(), setProductQuickMainImageAction: vi.fn(), uploadProductQuickImageAction: vi.fn() }));
import { ProduktRow } from '@/app/(telegram)/tg/admin/produkte/produkt-row';

const product = { id: '11111111-1111-4111-8111-111111111111', name: 'Цепь многослойная', artikelCode: null, preis: 70000, waehrung: 'KZT', aktiv: false, lagerbestand: 1, bildUrl: null, verkauft: false, reserviert: false };
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  m.remove.mockResolvedValue({ ok: true });
  m.archive.mockResolvedValue({ ok: true });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
function openRow(overrides = {}) {
  render(<ProduktRow {...product} {...overrides} />);
  fireEvent.click(screen.getByRole('button', { expanded: false }));
  return screen.getByRole('button', { name: 'Удалить товар' });
}

it.each([false, true])('offers direct deletion for an expanded product with active=%s', aktiv => {
  expect(openRow({ aktiv })).toBeVisible();
});

it('offers hiding even for the already inactive product and explains what hiding does', async () => {
  m.edit.mockResolvedValue({ ok: true });
  openRow();
  fireEvent.click(screen.getByRole('button', { name: 'Скрыть' }));
  await waitFor(() => expect(m.edit).toHaveBeenCalledWith({ produktId: product.id, hide: true }));
  expect(await screen.findByText(/Скрыто с витрины/)).toBeVisible();
  expect(screen.getByText(product.name)).toBeVisible();
});

it('offers the actual linked order as a resolution instead of a dead-end error', async () => {
  m.remove.mockResolvedValue({ ok: false, error: 'Товар связан с заказом.', resolution: { kind: 'orders', orders: [{ id: 'order-1', order_number: 23, status: 'pending', unpaid: true }] } });
  fireEvent.click(openRow());
  expect(await screen.findByRole('link', { name: /Заказ.*23/ })).toHaveAttribute('href', '/tg/admin/orders?order=order-1');
  expect(screen.getByRole('button', { name: 'Скрыть' })).toBeVisible();
});

it('confirms the product name and allows cancellation without deleting', () => {
  vi.mocked(window.confirm).mockReturnValue(false);
  fireEvent.click(openRow());
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining(product.name));
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Восстановить товар нельзя'));
  expect(m.remove).not.toHaveBeenCalled();
  expect(screen.getByText(product.name)).toBeVisible();
});

it('deletes the selected product and refreshes the current list without navigating away', async () => {
  fireEvent.click(openRow());
  await waitFor(() => expect(m.remove).toHaveBeenCalledWith({ id: product.id, name: product.name, confirmed: true }));
  await waitFor(() => expect(screen.queryByText(product.name)).not.toBeInTheDocument());
  expect(m.refresh).toHaveBeenCalledOnce();
  expect(m.haptic).toHaveBeenCalledWith('success');
});

it('keeps the product and shows the server blocker until the next operation', async () => {
  m.remove.mockResolvedValue({ ok: false, error: 'Товар связан с заказом. Используйте «Скрыть».' });
  fireEvent.click(openRow());
  expect(await screen.findByRole('alert')).toHaveTextContent('Товар связан с заказом');
  expect(screen.getByText(product.name)).toBeVisible();
  expect(m.refresh).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Удалить товар' })).toBeEnabled());
});

it('handles a lost connection and permits a retry', async () => {
  m.remove.mockRejectedValueOnce(new Error('connection lost'));
  fireEvent.click(openRow());
  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось удалить товар');
  expect(screen.getByText(product.name)).toBeVisible();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Удалить товар' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Удалить товар' }));
  await waitFor(() => expect(screen.queryByText(product.name)).not.toBeInTheDocument());
  expect(m.remove).toHaveBeenCalledTimes(2);
});

it('blocks duplicate deletion and competing mutations while deletion is pending', async () => {
  let finish!: (result: { ok: boolean }) => void;
  m.remove.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const button = openRow({ aktiv: true });
  const controls = ['Сохранить изменения', 'Скрыть', 'Зарезервировать 48ч', 'В канал (новинка)'].map(name => screen.getByRole('button', { name }));
  fireEvent.click(button);
  fireEvent.click(button);
  expect(m.remove).toHaveBeenCalledOnce();
  expect(window.confirm).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Удаляем…' })).toBeDisabled();
  for (const control of controls) {
    expect(control).toBeDisabled();
    fireEvent.click(control);
  }
  expect(m.edit).not.toHaveBeenCalled();
  expect(m.reserve).not.toHaveBeenCalled();
  expect(m.broadcast).not.toHaveBeenCalled();
  finish({ ok: true });
  await waitFor(() => expect(screen.queryByText(product.name)).not.toBeInTheDocument());
});

it('keeps a deletion blocker visible after an earlier save notification expires', async () => {
  vi.useFakeTimers();
  m.edit.mockResolvedValue({ ok: true });
  m.remove.mockResolvedValue({ ok: false, error: 'Товар связан с заказом. Используйте «Скрыть».' });
  openRow();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Скрыть' })); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Удалить товар' })); });
  expect(screen.getByRole('alert')).toHaveTextContent('Товар связан с заказом');
  act(() => { vi.advanceTimersByTime(3000); });
  expect(screen.getByRole('alert')).toHaveTextContent('Товар связан с заказом');
});

it('can archive an order-linked product without deleting it or publishing anything', async () => {
  openRow();
  fireEvent.click(screen.getByRole('button', { name: 'Убрать в архив' }));
  await waitFor(() => expect(m.archive).toHaveBeenCalledWith({ id: product.id, name: product.name, operation: 'archive', confirmed: true }));
  await waitFor(() => expect(screen.queryByText(product.name)).not.toBeInTheDocument());
  expect(m.remove).not.toHaveBeenCalled();
  expect(m.broadcast).not.toHaveBeenCalled();
});

it('restores an archived product without offering a direct publication action', async () => {
  openRow({ archiv: true });
  expect(screen.queryByRole('link', { name: 'Проверить и опубликовать' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Вернуть из архива' }));
  await waitFor(() => expect(m.archive).toHaveBeenCalledWith({ id: product.id, name: product.name, operation: 'restore', confirmed: true }));
  expect(m.broadcast).not.toHaveBeenCalled();
});

const channelPosts = [{ id: 'old-post', chat_id: '@galerie', message_id: 12, state: 'sent', media_sync_state: 'idle', photo_count: 3 }];
it('explains old channel deletion and requires separate confirmation before completing product deletion', async () => {
  m.remove.mockResolvedValue({ ok: false, error: 'Сначала удалите старую публикацию.', resolution: { kind: 'channel' } });
  m.loadRecovery.mockResolvedValue({ ok: true, posts: channelPosts });
  m.recover.mockResolvedValue({ ok: true });
  fireEvent.click(openRow());
  expect(await screen.findByRole('link', { name: /Открыть старую публикацию/ })).toHaveAttribute('href','https://t.me/galerie/12');
  expect(m.recover).not.toHaveBeenCalled();
  vi.mocked(window.confirm).mockReturnValue(false);
  const button = screen.getByRole('button', { name: 'Старое удалено — удалить товар' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  expect(m.recover).not.toHaveBeenCalled();
  vi.mocked(window.confirm).mockReturnValue(true);
  fireEvent.click(button);
  await waitFor(() => expect(m.recover).toHaveBeenCalledWith({ id: product.id, name: product.name, postIds: ['old-post'], confirmedDeleted: true, intent: 'delete' }));
  await waitFor(() => expect(screen.queryByText(product.name)).not.toBeInTheDocument());
});

it('can explicitly republish an exposed product once after confirmation that the old channel post was deleted', async () => {
  m.broadcast.mockResolvedValue({ ok: false, error: 'Отправка не подтверждена.' });
  m.loadRecovery.mockResolvedValue({ ok: true, posts: [{ ...channelPosts[0], state:'uncertain' }] });
  m.recover.mockResolvedValue({ ok: true, message: 'Опубликовано заново' });
  openRow({ aktiv:true });
  fireEvent.click(screen.getByRole('button', { name: 'В канал (новинка)' }));
  const button = await screen.findByRole('button', { name: 'Старое удалено — опубликовать заново' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(m.recover).toHaveBeenCalledTimes(1));
  expect(m.recover).toHaveBeenCalledWith({ id:product.id,name:product.name,postIds:['old-post'],confirmedDeleted:true,intent:'publish' });
  expect(m.broadcast).toHaveBeenCalledOnce();
});


it('preserves quick field drafts while collapsing the row', () => {
  openRow();
  fireEvent.change(screen.getByLabelText('Название'), {target:{value:'Черновик названия'}});
  fireEvent.click(screen.getByRole('button',{expanded:true}));
  fireEvent.click(screen.getByRole('button',{expanded:false}));
  expect(screen.getByLabelText('Название')).toHaveValue('Черновик названия');
});

it('blocks removal, hide and collapse until a quick edit completes', async () => {
  let finish!: (value:{ok:true})=>void;
  m.quickSave.mockReturnValue(new Promise(resolve=>{finish=resolve;}));
  const remove=openRow();
  fireEvent.change(screen.getByLabelText('Название'),{target:{value:'Новое название'}});
  fireEvent.click(screen.getByRole('button',{name:'Сохранить изменения'}));
  expect(remove).toBeDisabled();
  expect(screen.getByRole('button',{name:'Скрыть'})).toBeDisabled();
  expect(screen.getByRole('button',{expanded:true})).toBeDisabled();
  fireEvent.click(remove); expect(m.remove).not.toHaveBeenCalled();
  finish({ok:true});
  await waitFor(()=>expect(remove).toBeEnabled());
});
