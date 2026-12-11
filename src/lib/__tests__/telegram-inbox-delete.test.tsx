// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
const mocks = vi.hoisted(() => ({ remove: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh, replace: mocks.replace }) }));
vi.mock('@/app/(telegram)/tg/admin/inbox/delete-action', () => ({ deleteTelegramConversationAction: mocks.remove }));
import { DeleteConversation } from '@/app/(telegram)/tg/admin/inbox/delete-conversation';
const id = '11111111-1111-4111-8111-111111111111';
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Удалить диалог с Audit Test' }));
const confirm = () => fireEvent.click(screen.getByRole('button', { name: 'Удалить диалог' }));

describe('delete inbox conversation confirmation', () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(cleanup);
  it('does not delete on opening, cancellation or Escape', () => {
    render(<DeleteConversation id={id} name="Audit Test" />);
    open();
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Audit Test');
    fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    open();
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
  it('keeps failures visible and allows retry after a network error', async () => {
    mocks.remove.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ok: true });
    render(<DeleteConversation id={id} name="Audit Test" />);
    open(); confirm();
    expect(await screen.findByRole('alert')).toHaveTextContent('Нет соединения');
    expect(mocks.refresh).not.toHaveBeenCalled();
    confirm();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });
  it('prevents duplicate requests and returns from the detail page after success', async () => {
    let finish!: (value: { ok: true }) => void;
    mocks.remove.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<DeleteConversation id={id} name="Audit Test" returnToList />);
    open(); confirm();
    expect(screen.getByRole('button', { name: 'Удаление…' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Удаление…' }));
    expect(mocks.remove).toHaveBeenCalledOnce();
    expect(mocks.remove).toHaveBeenCalledWith({ id, confirmed: true });
    await act(async () => finish({ ok: true }));
    expect(mocks.replace).toHaveBeenCalledWith('/tg/admin/inbox');
  });
  it('retains an actionable server-side error', async () => {
    mocks.remove.mockResolvedValue({ ok: false, error: 'Обновите страницу.' });
    render(<DeleteConversation id={id} name="Audit Test" />);
    open(); confirm();
    expect(await screen.findByRole('alert')).toHaveTextContent('Обновите страницу.');
    expect(screen.getByRole('button', { name: 'Удалить диалог' })).toBeEnabled();
  });
});
