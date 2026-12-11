import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ query: vi.fn(), ingest: vi.fn() }));
vi.mock('@/lib/db', () => ({ query: mocks.query }));
vi.mock('@/lib/db/telegram-channel-import', () => ({ ingestChannelPost: mocks.ingest }));
import { POST } from '@/app/api/telegram/webhook/[secret]/route';
beforeEach(() => {
  vi.unstubAllEnvs(); vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Network forbidden in channel tests'); })); mocks.query.mockReset(); mocks.ingest.mockReset();
  mocks.query.mockResolvedValue({ rows: [{ id: 7, webhook_verify_token: 'test-secret', access_token: 'test-only' }] });
});
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const post = { message_id: 1, date: 100, chat: { id: -1001234567890, type: 'channel' }, text: 'Ваза\n250 EUR' };
function request(update: unknown, header = 'test-secret') {
  return POST(new NextRequest('https://example.test/api/telegram/webhook/test-secret', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': header }, body: JSON.stringify(update) }), { params: Promise.resolve({ secret: 'test-secret' }) });
}
it('silently isolates disabled channels before any DM/lead routing', async () => {
  const result = await request({ update_id: 1, channel_post: post });
  expect(result.status).toBe(200);
  expect(mocks.query).toHaveBeenCalledTimes(1);
  expect(mocks.ingest).not.toHaveBeenCalled();
});
it('commits authorized channel edits and returns retryable failure on DB error', async () => {
  vi.stubEnv('TELEGRAM_CHANNEL_IMPORT_ENABLED', 'true');
  vi.stubEnv('TELEGRAM_CHANNEL_IMPORT_CHAT_ID', '-1001234567890');
  vi.stubEnv('TELEGRAM_CHANNEL_IMPORT_ACCOUNT_ID', '7');
  mocks.ingest.mockRejectedValue(new Error('test database unavailable'));
  expect((await request({ update_id: 2, edited_channel_post: { ...post, edit_date: 200 } })).status).toBe(503);
  expect(mocks.ingest).toHaveBeenCalledTimes(1);
  mocks.ingest.mockResolvedValue('draft-id');
  expect((await request({ update_id: 2, edited_channel_post: { ...post, edit_date: 200 } })).status).toBe(200);
  expect(mocks.query).toHaveBeenCalledTimes(2);
});
it('requires webhook header before channel processing', async () => {
  expect((await request({ update_id: 1, channel_post: post }, 'wrong')).status).toBe(401);
  expect(mocks.ingest).not.toHaveBeenCalled();
});
