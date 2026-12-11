// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
const mocks = vi.hoisted(() => ({ action: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock('@/app/(telegram)/tg/admin/inbox/bulk-action', () => ({ bulkInboxAction: mocks.action }));
import { InboxSelection, SelectConversation } from '@/app/(telegram)/tg/admin/inbox/selection';
const entries = [{ id:'one', name:'Test One', archived:false }, { id:'two', name:'Test Two', archived:false }];
function Fixture({ archived = false }: { archived?: boolean }) {
  return <InboxSelection entries={entries.map(entry => ({ ...entry, archived }))}>{entries.map(entry => <SelectConversation key={entry.id} id={entry.id} name={entry.name} />)}</InboxSelection>;
}
const selectOne = () => fireEvent.click(screen.getByRole('checkbox', { name:'Выбрать диалог с Test One' }));
const selectAll = () => fireEvent.click(screen.getByRole('checkbox', { name:'Выбрать все диалоги на странице' }));
describe('page-scoped inbox selection', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.action.mockResolvedValue({ ok:true, affected:1 }); });
  afterEach(cleanup);
  it('supports one, partial, all and cleared selection', () => {
    render(<Fixture />); selectOne();
    expect(screen.getByText('Выбрано: 1')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name:'Выбрать все диалоги на странице' })).toBePartiallyChecked();
    selectAll(); expect(screen.getByText('Выбрано: 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name:'Снять выбор' }));
    expect(screen.queryByRole('button', { name:'Удалить выбранные' })).not.toBeInTheDocument();
  });
  it('archives only selected IDs and clears selection after success', async () => {
    render(<Fixture />); selectOne();
    fireEvent.click(screen.getByRole('button', { name:'Архивировать выбранные' }));
    await waitFor(() => expect(mocks.action).toHaveBeenCalledWith({ ids:['one'], operation:'archive' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Архивировано: 1');
    expect(screen.getByRole('checkbox', { name:'Выбрать диалог с Test One' })).not.toBeChecked();
  });
  it('offers restoring archived selections', async () => {
    render(<Fixture archived />); selectOne();
    expect(screen.queryByRole('button', { name:'Архивировать выбранные' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name:'Вернуть выбранные в открытые' }));
    await waitFor(() => expect(mocks.action).toHaveBeenCalledWith({ ids:['one'], operation:'restore' }));
  });
  it('requires one confirmation with names and count for batch deletion, supporting cancellation', async () => {
    let finish!: (result: { ok:true; affected:number }) => void;
    mocks.action.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<Fixture />); selectAll();
    fireEvent.click(screen.getByRole('button', { name:'Удалить выбранные' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Test One');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Test Two');
    fireEvent.click(screen.getByRole('button', { name:'Отмена' }));
    expect(mocks.action).not.toHaveBeenCalled();
    expect(screen.getByText('Выбрано: 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name:'Удалить выбранные' }));
    fireEvent.click(screen.getByRole('button', { name:'Удалить (2)' }));
    expect(screen.getByRole('button', { name:'Удаление…' })).toBeDisabled();
    expect(mocks.action).toHaveBeenCalledOnce();
    expect(mocks.action).toHaveBeenCalledWith({ ids:['one','two'], operation:'delete', confirmed:true });
    await act(async () => finish({ ok:true, affected:2 }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
  it('keeps selection on network failure and retries', async () => {
    mocks.action.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ok:true, affected:1 });
    render(<Fixture />); selectOne();
    fireEvent.click(screen.getByRole('button', { name:'Архивировать выбранные' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Выбор сохранён');
    expect(screen.getByRole('checkbox', { name:'Выбрать диалог с Test One' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name:'Архивировать выбранные' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Архивировано: 1');
  });
});
