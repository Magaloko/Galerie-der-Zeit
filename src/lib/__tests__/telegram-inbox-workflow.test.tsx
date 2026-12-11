// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), list: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: mocks.auth }));
vi.mock('@/lib/telegram/webapp-session', () => ({ getWebAppSession: async () => ({ role: 'admin' }) }));
vi.mock('@/lib/db/leads', () => ({ leadsListe: mocks.list }));
vi.mock('@/app/(telegram)/tg/auth-gate', () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => children }));
import InboxPage from '@/app/(telegram)/tg/admin/inbox/page';
describe('Inbox ownership visibility', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ id: 'admin' }); });
  afterEach(cleanup);
  it('rechecks admin access before fetching leads', async () => {
    mocks.auth.mockResolvedValue(null);
    mocks.list.mockResolvedValue({ items: [] });
    render(await InboxPage({}));
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it('reports database failure rather than all messages processed', async () => {
    mocks.list.mockRejectedValue(new Error('DB down'));
    render(await InboxPage({}));
    expect(screen.getByRole('alert').textContent).toContain('Не удалось загрузить');
    expect(screen.queryByText('Все сообщения обработаны.')).toBeNull();
  });
  it('shows the assigned owner on inquiry cards', async () => {
    mocks.list.mockResolvedValue({ items: [{ id: 'lead', quelle: 'telegram', status: 'in_arbeit', kontakt_name: 'Анна', zugewiesen_an: 'admin', zugewiesen_an_name: 'Оператор', erstellt_am: new Date().toISOString() }] });
    render(await InboxPage({}));
    expect(screen.getByLabelText('Ответственный: Оператор')).toBeTruthy();
  });
});
