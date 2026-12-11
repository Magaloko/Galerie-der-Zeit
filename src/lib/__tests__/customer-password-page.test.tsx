// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ auth: vi.fn(), query: vi.fn() }));
vi.mock('@/lib/auth/config', () => ({ auth: m.auth }));
vi.mock('@/lib/db', () => ({ query: m.query }));
vi.mock('next/navigation', () => ({ redirect: (path: string) => { throw new Error(`redirect:${path}`); } }));
import Page from '@/app/kunde/passwort/page';

async function pageElement() {
  return Page.constructor.name === 'AsyncFunction' ? await Page() : <Page />;
}

beforeEach(() => {
  m.auth.mockResolvedValue({ user: { id: 'customer-a', role: 'customer', email: null } });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('explains a passwordless Telegram account instead of asking for a nonexistent current password', async () => {
  m.query.mockResolvedValue({ rows: [{ id: 'customer-a', email: null, passwort_hash: null }] });
  render(await pageElement());
  expect(screen.queryByLabelText(/Текущий пароль/)).toBeNull();
  expect(screen.getByText(/пароль.*не задан/i)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Обновить пароль' })).toBeNull();
});

it('keeps the password change form for customers with a password, including those without email', async () => {
  m.query.mockResolvedValue({ rows: [{ id: 'customer-a', email: null, passwort_hash: 'server-only-hash' }] });
  const { container } = render(await pageElement());
  expect(screen.getByLabelText(/Текущий пароль/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Обновить пароль' })).toBeTruthy();
  expect(container.innerHTML).not.toContain('server-only-hash');
});

it('redirects missing customers and non-customer sessions to sign in', async () => {
  m.query.mockResolvedValue({ rows: [] });
  await expect(pageElement()).rejects.toThrow('redirect:/kunde/anmelden');
  m.auth.mockResolvedValue({ user: { id: 'admin', role: 'admin' } });
  await expect(pageElement()).rejects.toThrow('redirect:/kunde/anmelden');
});
