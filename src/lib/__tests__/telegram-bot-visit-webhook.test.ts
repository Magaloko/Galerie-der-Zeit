import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const m = vi.hoisted(() => ({ query: vi.fn(), event: vi.fn(), send: vi.fn(), reserve: vi.fn(), adminLink: vi.fn(), admin: vi.fn() }));
vi.mock('@/lib/db', () => ({ query: m.query }));
vi.mock('@/lib/db/crm', () => ({ eventLoggen: m.event }));
vi.mock('@/lib/db/leads', () => ({ leadAusKanalErstellen: vi.fn(), leadKonvertierenZuCustomer: vi.fn() }));
vi.mock('@/lib/notifications/lead-notify', () => ({ notifyNewLead: vi.fn() }));
vi.mock('@/lib/db/customer-telegram', () => ({ customerByTelegramChatId: vi.fn().mockResolvedValue(null), customerTelegramVerknuepfen: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/db/admin-telegram', () => ({ adminTelegramVerknuepfen: m.adminLink }));
vi.mock('@/lib/telegram/role-resolver', () => ({ benutzerByTelegramChatId: m.admin }));
vi.mock('@/lib/telegram/client', () => ({ sendMessage: m.send, sendPhoto: m.send, answerPreCheckoutQuery: vi.fn(), answerCallbackQuery: vi.fn(), setChatMenuButton: m.send, setMyCommands: m.send }));
vi.mock('@/lib/db/feature-flags', () => ({ isFeatureEnabled: vi.fn().mockResolvedValue(true) }));
vi.mock('@/lib/db/marketing-strings', () => ({ getMarketingString: vi.fn().mockResolvedValue('') }));
vi.mock('@/lib/telegram/payment-handler', () => ({ handleSuccessfulPayment: vi.fn() }));
vi.mock('@/lib/telegram/customer-commands', () => ({ handleCustomerCommand: vi.fn() }));
vi.mock('@/lib/db/webhook-events', () => ({ webhookEventReserveOnce: m.reserve, webhookEventMarkProcessed: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/site-url', () => ({ getSiteUrl: () => 'https://example.test' }));
import { POST } from '@/app/api/telegram/webhook/[secret]/route';
const text = '/start item_12345678-1234-1234-1234-123456789abc';
const message = () => ({ message_id: 1, date: 1, text, chat: { id: 42, type: 'private' }, from: { id: 42, first_name: 'Ada', is_bot: false } });
async function post(msg = message(), secret = 'secret') {
  return POST(new NextRequest('https://example.test/api/telegram/webhook/secret', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': secret }, body: JSON.stringify({ update_id: 13, message: msg }) }), { params: Promise.resolve({ secret: 'secret' }) });
}
beforeEach(() => {
  vi.clearAllMocks(); m.query.mockImplementation(async (sql: string) => ({ rows: sql.includes('kanal_konten') ? [{ id: 7, username: 'GalleryBot', access_token: 'test', webhook_verify_token: 'secret' }] : [{ name: 'Vase', slug: 'vase' }] }));
  m.send.mockResolvedValue({}); m.event.mockResolvedValue(undefined); m.reserve.mockResolvedValue(true); m.admin.mockResolvedValue(null); m.adminLink.mockResolvedValue(null);
});
it('records a verified private product start and preserves product navigation', async () => {
  expect((await post()).status).toBe(200);
  expect(m.event).toHaveBeenCalledWith(expect.objectContaining({ typ: 'bot_started', daten: expect.objectContaining({ telegram_id: '42', entry: 'product' }) }));
  expect(JSON.stringify(m.send.mock.calls)).toContain('/tg/produkt/vase');
});
it('records a direct start without requiring registration', async () => {
  expect((await post({ ...message(), text: '/start' })).status).toBe(200);
  expect(m.event).toHaveBeenCalledWith(expect.objectContaining({ customer_id: undefined, typ: 'bot_started', daten: expect.objectContaining({ telegram_id: '42', entry: 'direct' }) }));
});
it('never stores account-link tokens while still handling their normal response', async () => {
  const token = 'SECRET_customer_token_123456';
  expect((await post({ ...message(), text: `/start ${token}` })).status).toBe(200);
  expect(m.event).toHaveBeenCalledOnce();
  expect(JSON.stringify([...m.reserve.mock.calls, ...m.event.mock.calls])).not.toContain(token);
});
it('rejects forged webhook context before recording any metrics', async () => {
  expect((await post(message(), 'forged')).status).toBe(401);
  expect(m.reserve).not.toHaveBeenCalled(); expect(m.event).not.toHaveBeenCalled();
});
it('ignores group starts for CRM', async () => {
  const msg = message(); msg.chat.type = 'group';
  expect((await post(msg)).status).toBe(200);
  expect(m.reserve).not.toHaveBeenCalled();
});
it('continues normal product navigation when metrics fail', async () => {
  m.reserve.mockRejectedValueOnce(new Error('DB unavailable'));
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect((await post()).status).toBe(200);
  expect(JSON.stringify(m.send.mock.calls)).toContain('/tg/produkt/vase');
  log.mockRestore();
});
it('does not count a newly linked admin as a visitor', async () => {
  m.adminLink.mockResolvedValue({ id: 'admin', name: 'Admin' });
  expect((await post({ ...message(), text: '/start SECRET_admin_token_123456' })).status).toBe(200);
  expect(m.reserve).not.toHaveBeenCalled(); expect(m.event).not.toHaveBeenCalled();
});
