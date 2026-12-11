import { beforeAll, afterAll, beforeEach, describe, it, expect, vi } from 'vitest';
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from './test-db';
import { __setPoolForTesting } from '../db';
const session = vi.hoisted(() => vi.fn());
vi.mock('@/lib/telegram/webapp-session', () => ({ getWebAppSession: session }));
import { loadTelegramSettings, saveTelegramSettings } from '../telegram/notification-settings';

describe.skipIf(!testDbAvailable())('Telegram preferences identity and persistence', () => {
  let admin: string, customer: string;
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(getTestPool()); });
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  beforeEach(async () => {
    await getTestPool()!.query('TRUNCATE sebo.benutzer, sebo.customers CASCADE');
    admin = (await getTestPool()!.query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle,telegram_chat_id) VALUES ('admin@test.invalid','x','admin',42) RETURNING id")).rows[0].id;
    customer = (await getTestPool()!.query("INSERT INTO sebo.customers(email,telegram_chat_id) VALUES ('customer@test.invalid',43) RETURNING id")).rows[0].id;
  });
  it('persists independent admin alert and digest choices', async () => {
    session.mockResolvedValue({ role: 'admin', subjectId: admin, tgId: 42 });
    await saveTelegramSettings({ alerts: false, digest: true });
    expect(await loadTelegramSettings()).toMatchObject({ role: 'admin', alerts: false, digest: true });
    await saveTelegramSettings({ alerts: true, digest: false });
    expect(await loadTelegramSettings()).toMatchObject({ role: 'admin', alerts: true, digest: false });
  });
  it('cannot change another Telegram account even with its subject ID', async () => {
    session.mockResolvedValue({ role: 'customer', subjectId: customer, tgId: 99 });
    expect(await loadTelegramSettings()).toBeNull();
    await expect(saveTelegramSettings({ alerts: false, digest: false })).rejects.toThrow();
    session.mockResolvedValue({ role: 'customer', subjectId: customer, tgId: 43 });
    expect((await loadTelegramSettings())?.alerts).toBe(true);
  });
  it('blocks an inactive admin and a removed Telegram binding', async () => {
    session.mockResolvedValue({ role: 'admin', subjectId: admin, tgId: 42 });
    await getTestPool()!.query('UPDATE sebo.benutzer SET aktiv=false WHERE id=$1', [admin]);
    await expect(saveTelegramSettings({ alerts: false, digest: false })).rejects.toThrow();
    session.mockResolvedValue({ role: 'customer', subjectId: customer, tgId: 43 });
    await getTestPool()!.query('UPDATE sebo.customers SET telegram_chat_id=NULL WHERE id=$1', [customer]);
    await expect(saveTelegramSettings({ alerts: false, digest: false })).rejects.toThrow();
  });
});
