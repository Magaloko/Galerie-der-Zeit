import { expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ query: vi.fn(), send: vi.fn() }));
vi.mock('@/lib/db', () => ({ query: mocks.query }));
vi.mock('@/lib/telegram/client', () => ({ sendMessage: mocks.send }));
import { notifyAdminsTelegram } from '../notifications/admin-telegram';

it('routes digests to digest subscribers and alerts to alert subscribers', async () => {
  mocks.query.mockImplementation(async (sql: string) => {
    if (sql.includes('access_token')) return { rows: [{ access_token: 'test-token' }] };
    if (sql.includes('telegram_digest_aktiv = true')) return { rows: [{ id: 'digest', telegram_chat_id: 20 }] };
    if (sql.includes('telegram_notifications_aktiv = true')) return { rows: [{ id: 'alerts', telegram_chat_id: 10 }] };
    return { rows: [] };
  });
  await notifyAdminsTelegram('digest', { category: 'digest' });
  expect(mocks.send.mock.calls.map(call => call[1])).toEqual([20]);
  mocks.send.mockClear();
  await notifyAdminsTelegram('alert');
  expect(mocks.send.mock.calls.map(call => call[1])).toEqual([10]);
});
