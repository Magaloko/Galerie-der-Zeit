import bcrypt from 'bcryptjs';
import { beforeEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ auth: vi.fn(), query: vi.fn() }));
vi.mock('@/lib/auth/config', () => ({ auth: m.auth }));
vi.mock('@/lib/db', () => ({ query: m.query }));
import { passwortAendernAction } from '@/app/kunde/passwort/actions';

let passwordHash: string;
beforeEach(async () => {
  vi.clearAllMocks();
  passwordHash = await bcrypt.hash('old-password', 4);
  m.auth.mockResolvedValue({ user: { id: 'customer-a', role: 'customer', email: null } });
  m.query.mockImplementation(async (sql: string, args: unknown[]) => {
    if (sql.startsWith('SELECT')) {
      // The database only returns the authenticated account when selected by ID.
      return { rows: args[0] === 'customer-a' ? [{ id: 'customer-a', email: null, passwort_hash: passwordHash }] : [] };
    }
    return { rows: [], rowCount: 1 };
  });
});

function form(oldPassword = 'old-password') {
  const data = new FormData();
  data.set('altes_passwort', oldPassword);
  data.set('neues_passwort', 'new-password');
  data.set('neues_passwort_wdh', 'new-password');
  return data;
}

it('changes the authenticated customer password without requiring an email', async () => {
  expect(await passwortAendernAction(null, form())).toEqual({ ok: true });
  const update = m.query.mock.calls.find(([sql]) => sql.startsWith('UPDATE'));
  expect(update?.[1][1]).toBe('customer-a');
  expect(await bcrypt.compare('new-password', update?.[1][0])).toBe(true);
});

it('uses the session ID even when the email is stale or belongs to another customer', async () => {
  m.auth.mockResolvedValue({ user: { id: 'customer-a', role: 'customer', email: 'other@example.invalid' } });
  expect(await passwortAendernAction(null, form())).toEqual({ ok: true });
});

it('explains passwordless accounts and never creates a password through this action', async () => {
  m.query.mockResolvedValue({ rows: [{ id: 'customer-a', email: null, passwort_hash: null }] });
  const result = await passwortAendernAction(null, form());
  expect(result.ok).toBeUndefined();
  expect(result.fehler).toMatch(/пароль.*не задан/i);
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(false);
});

it('rejects an incorrect current password', async () => {
  expect(await passwortAendernAction(null, form('wrong-password'))).toEqual({ fehler: 'Текущий пароль неверен' });
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(false);
});

it('rejects an unauthenticated or non-customer session before accessing account data', async () => {
  for (const session of [null, { user: { id: 'admin', role: 'admin' } }, { user: { role: 'customer' } }]) {
    m.auth.mockResolvedValue(session);
    expect(await passwortAendernAction(null, form())).toEqual({ fehler: 'Вы не авторизованы' });
  }
  expect(m.query).not.toHaveBeenCalled();
});

it('keeps existing email/password accounts working', async () => {
  m.auth.mockResolvedValue({ user: { id: 'customer-a', role: 'customer', email: 'a@example.invalid' } });
  expect(await passwortAendernAction(null, form())).toEqual({ ok: true });
});

it('does not update a missing account or mismatched new passwords', async () => {
  m.query.mockResolvedValue({ rows: [] });
  expect(await passwortAendernAction(null, form())).toEqual({ fehler: 'Аккаунт не найден' });
  const data = form();
  data.set('neues_passwort_wdh', 'different-password');
  expect(await passwortAendernAction(null, data)).toEqual({ fehler: 'Пароли не совпадают' });
  expect(m.query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(false);
});
