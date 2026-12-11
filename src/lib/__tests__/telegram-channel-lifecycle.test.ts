import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ query: vi.fn(), editText: vi.fn(), editCaption: vi.fn(), auth: vi.fn() }));
vi.mock('@/lib/db', () => ({ withTransaction: (fn: (c: unknown) => unknown) => fn({ query: m.query }) }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: m.auth }));
vi.mock('@/lib/telegram/neuheiten', () => ({ loadBroadcastBotToken: async () => 'test' }));
vi.mock('@/lib/telegram/client', () => ({ editMessageText: m.editText, editMessageCaption: m.editCaption }));
import { markChannelPostSoldAction } from '@/app/(telegram)/tg/admin/kanal/actions';
const id = '11111111-1111-4111-8111-111111111111';
beforeEach(() => { vi.resetAllMocks(); m.auth.mockResolvedValue({ id }); });
function post(extra = {}) { m.query.mockResolvedValueOnce({ rows: [{ state: 'sent', message_id: 123, chat_id: '@galerie', original_content: '<b>Ваза</b>', content_kind: 'text', eligible: true, ...extra }] }).mockResolvedValue({ rows: [] }); }
it('requires admin authorization before database or Telegram access', async () => {
  m.auth.mockResolvedValue(null);
  expect((await markChannelPostSoldAction(id)).ok).toBe(false);
  expect(m.query).not.toHaveBeenCalled(); expect(m.editText).not.toHaveBeenCalled();
});
it.each(['text', 'photo', 'album'])('preserves original %s and clears keyboard', async content_kind => {
  post({ content_kind });
  expect((await markChannelPostSoldAction(id)).ok).toBe(true);
  expect(content_kind === 'photo' ? m.editCaption : m.editText).toHaveBeenCalledWith('test', '@galerie', 123, '<b>Ваза</b>\n\n✓ <b>Продано</b>', { parse_mode: 'HTML', reply_markup: { inline_keyboard: [] } });
  expect(m.query.mock.calls[1][0]).toContain('sold_marked_at');
});
it.each([{ eligible: false }, { state: 'uncertain' }, { original_content: null }, { message_id: null }])('refuses unsafe update %j', async extra => {
  post(extra); expect((await markChannelPostSoldAction(id)).ok).toBe(false); expect(m.editText).not.toHaveBeenCalled();
});
it('does not edit twice after confirmed success', async () => {
  post({ sold_marked_at: 'today' }); expect((await markChannelPostSoldAction(id)).ok).toBe(true); expect(m.editText).not.toHaveBeenCalled();
});
it('records retryable error without discarding original content', async () => {
  post(); m.editText.mockRejectedValue(new Error('timeout'));
  expect((await markChannelPostSoldAction(id)).ok).toBe(false);
  expect(m.query.mock.calls[1][0]).toContain('sold_last_error');
});
it('accepts Telegram not modified after an ambiguous previous edit', async () => {
  post(); m.editText.mockRejectedValue(new Error('Telegram API editMessageText fehlgeschlagen: Bad Request: message is not modified'));
  expect((await markChannelPostSoldAction(id)).ok).toBe(true);
});
