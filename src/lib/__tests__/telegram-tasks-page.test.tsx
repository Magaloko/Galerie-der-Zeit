// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), list: vi.fn() }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: mocks.auth }));
vi.mock('@/lib/db/telegram-tasks', () => ({ listTelegramTasks: mocks.list }));
vi.mock('@/app/(telegram)/tg/auth-gate', () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/app/(telegram)/tg/admin/tasks/task-client', () => ({ TaskControls: () => <div>Изменить задачу</div> }));
import TasksPage from '@/app/(telegram)/tg/admin/tasks/page';
import NewTaskPage from '@/app/(telegram)/tg/admin/tasks/neu/page';
describe('Telegram task worklist', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ id: 'admin' }); mocks.list.mockResolvedValue([]); });
  afterEach(cleanup);
  it('does not query private CRM rows when access was revoked', async () => {
    mocks.auth.mockResolvedValue(null);
    render(await TasksPage({}));
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it('shows a load failure rather than an empty success', async () => {
    mocks.list.mockRejectedValue(new Error('DB down'));
    render(await TasksPage({}));
    expect(screen.getByRole('alert').textContent).toContain('Не удалось загрузить');
    expect(screen.queryByText('Открытых задач нет.')).toBeNull();
  });
  it('shows customer, VIP, product, owner, due date, status and next step', async () => {
    mocks.list.mockResolvedValue([{ id: 'task', titel: 'Позвонить', customer_id: 'customer', customer_name: 'Анна',
      preview_id: 'vip', preview_title: 'Ваза VIP', produkt_id: 'product', product_name: 'Ваза',
      zugewiesen_an: 'admin', zugewiesen_an_name: 'Оператор', faellig_am: '2026-09-25T00:00:00Z', status: 'in_arbeit', beschreibung: 'Уточнить доставку' }]);
    render(await TasksPage({}));
    expect(screen.getByRole('link', { name: 'Клиент: Анна' }).getAttribute('href')).toBe('/tg/admin/kunden/customer');
    expect(screen.getByRole('link', { name: 'VIP: Ваза VIP' }).getAttribute('href')).toBe('/tg/admin/vip/vip');
    expect(screen.getByRole('link', { name: 'Товар: Ваза' }).getAttribute('href')).toBe('/tg/admin/produkte/product');
    expect(screen.getByText(/Оператор/)).toBeTruthy();
    expect(screen.getByText(/25.09.2026/)).toBeTruthy();
    expect(screen.getByText('В работе')).toBeTruthy();
    expect(screen.getByText('Уточнить доставку')).toBeTruthy();
  });
  it('offers a native create entry, consistent back navigation and real task filters when empty', async () => {
    render(await TasksPage({}));
    expect(screen.getByRole('link', { name: 'Админ' }).getAttribute('href')).toBe('/tg/admin');
    expect(screen.getByRole('link', { name: 'Новая задача' }).getAttribute('href')).toBe('/tg/admin/tasks/neu');
    expect(screen.getByRole('link', { name: 'Открытые' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Завершённые' }).getAttribute('href')).toBe('/tg/admin/tasks?view=completed');
    expect(screen.getByRole('heading', { name: 'Открытых задач нет' })).toBeTruthy();
  });
  it.each(['mine', 'unassigned', 'completed'])('passes the %s view and authenticated actor to the CRM query', async view => {
    render(await TasksPage({ searchParams: Promise.resolve({view}) }));
    expect(mocks.list).toHaveBeenCalledWith(view, 'admin');
  });
  it('normalizes an unknown filter', async () => {
    render(await TasksPage({ searchParams: Promise.resolve({view:'anything'}) }));
    expect(mocks.list).toHaveBeenCalledWith('open', 'admin');
  });
  it('does not expose the creation form to a revoked administrator', async () => {
    mocks.auth.mockResolvedValue(null);
    render(await NewTaskPage());
    expect(screen.queryByRole('textbox', {name:'Название'})).toBeNull();
  });
});
