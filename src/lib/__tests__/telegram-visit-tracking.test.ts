import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ event: vi.fn(), reserve: vi.fn(), processed: vi.fn(), customer: vi.fn(), admin: vi.fn() }));
vi.mock('@/lib/db/crm', () => ({ eventLoggen: m.event }));
vi.mock('@/lib/db/webhook-events', () => ({ webhookEventReserveOnce: m.reserve, webhookEventMarkProcessed: m.processed }));
vi.mock('@/lib/db/customer-telegram', () => ({ customerByTelegramChatId: m.customer }));
vi.mock('@/lib/telegram/role-resolver', () => ({ benutzerByTelegramChatId: m.admin }));
import { trackBotStart } from '@/lib/telegram/visit-tracking';
import type { TelegramUpdate } from '@/lib/telegram/client';
const update = (text = '/start'): TelegramUpdate => ({ update_id: 123, message: { message_id: 9, date: 1, text, chat: { id: 42, type: 'private' }, from: { id: 42, is_bot: false, first_name: 'Ada', last_name: 'L', username: 'ada' } } });
beforeEach(() => { vi.clearAllMocks(); m.reserve.mockResolvedValue(true); m.processed.mockResolvedValue(undefined); m.event.mockResolvedValue(undefined); m.admin.mockResolvedValue(null); m.customer.mockResolvedValue(null); });
describe('verified bot starts', () => {
  it('stores verified Telegram identity and the linked customer without registering guests', async () => {
    m.customer.mockResolvedValue({ id: 'customer-42' });
    await trackBotStart(update(), 7);
    expect(m.event).toHaveBeenCalledWith({ customer_id: 'customer-42', typ: 'bot_started', quelle: 'telegram', daten: { telegram_id: '42', telegram_username: 'ada', telegram_name: 'Ada L', entry: 'direct' } });
    expect(m.customer).toHaveBeenCalledWith(42);
    expect(m.admin).toHaveBeenCalledWith(42, { throwOnError: true });
    expect(m.reserve).toHaveBeenCalledWith('telegram', 'bot_started:7:123', 'bot_started', {});
  });
  it.each([
    ['/start item_12345678-1234-1234-1234-123456789abc', { entry: 'product' }],
    ['/start instagram', { entry: 'campaign', source: 'instagram' }],
    ['/start SECRET_account_link_token_123456', { entry: 'direct' }],
  ])('keeps only safe entry classification for %s', async (text, classification) => {
    await trackBotStart(update(text), 7);
    expect(m.event.mock.calls[0][0]).toMatchObject({ customer_id: undefined, daten: classification });
    if (text !== '/start instagram') expect(JSON.stringify([...m.event.mock.calls, ...m.reserve.mock.calls])).not.toContain(text.slice(7));
  });
  it('does not repeat the CRM insert when an update has a reservation', async () => {
    m.reserve.mockResolvedValue(false);
    await trackBotStart(update(), 7);
    expect(m.event).not.toHaveBeenCalled();
  });
  it.each(['group', 'bot', 'edited', 'mismatch', 'admin', 'missing-update', 'caption', 'menu'])('excludes %s traffic', async kind => {
    const u = update();
    if (kind === 'group') u.message!.chat.type = 'group';
    if (kind === 'bot') u.message!.from!.is_bot = true;
    if (kind === 'edited') { u.edited_message = u.message; delete u.message; }
    if (kind === 'mismatch') u.message!.from!.id = 99;
    if (kind === 'admin') m.admin.mockResolvedValue({ id: 'admin' });
    if (kind === 'missing-update') delete (u as Partial<TelegramUpdate>).update_id;
    if (kind === 'caption') { u.message!.caption = '/start'; delete u.message!.text; }
    if (kind === 'menu') u.message!.text = '/menu';
    await trackBotStart(u, 7);
    expect(m.reserve).not.toHaveBeenCalled();
    expect(m.event).not.toHaveBeenCalled();
  });
  it.each(['admin', 'customer', 'reserve', 'event', 'processed'] as const)('does not throw on %s failure', async boundary => {
    m[boundary].mockRejectedValueOnce(new Error('unavailable'));
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(trackBotStart(update(), 7)).resolves.toBeUndefined();
    log.mockRestore();
  });
});
