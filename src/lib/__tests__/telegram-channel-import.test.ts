import { describe, expect, it } from 'vitest';
import { channelImportConfig, channelPostInput, captionSuggestion } from '@/lib/telegram/channel-import';

const env = { TELEGRAM_CHANNEL_IMPORT_ENABLED: 'true', TELEGRAM_CHANNEL_IMPORT_CHAT_ID: '-1001234567890', TELEGRAM_CHANNEL_IMPORT_ACCOUNT_ID: '7' };
const post = { message_id: 12, date: 100, chat: { id: -1001234567890, type: 'channel' as const }, photo: [{ file_id: 'photo', file_unique_id: 'unique', width: 100, height: 100 }], caption: 'Ваза\n250 EUR' };
describe('caption suggestions (never publication facts)', () => {
  it('preserves raw captions and only suggests one explicit ISO-currency price', () => {
    expect(captionSuggestion(['Ваза\n250 EUR'])).toEqual({ name: 'Ваза', description: 'Ваза\n250 EUR', price: '250', currency: 'EUR', conflict: false });
    for (const text of ['Ваза\n1980', 'Ваза\nЦена: 250', 'Ваза\n$250', 'Ваза\n1.000 EUR', 'Ваза\n250 EUR\n300 USD']) {
      expect(captionSuggestion([text]).price).toBeNull();
    }
    expect(captionSuggestion(['Ваза\n250 EUR', 'Другая ваза\n300 EUR']).conflict).toBe(true);
    expect(captionSuggestion([]).name).toBe('');
  });
});

describe('channel authorization', () => {
  it('requires explicit enablement, exact numeric channel and exact webhook account', () => {
    expect(channelImportConfig({})).toBeNull();
    expect(channelImportConfig(env)).toEqual({ chatId: '-1001234567890', accountId: 7 });
    for (const value of ['@galeriederzeit', '-1', ' -1001234567890', '-1001234567890 ', '-1001e10']) {
      expect(channelImportConfig({ ...env, TELEGRAM_CHANNEL_IMPORT_CHAT_ID: value })).toBeNull();
    }
    expect(channelPostInput({ update_id: 1, channel_post: post }, 8, env)).toBeNull();
    expect(channelPostInput({ update_id: 1, channel_post: { ...post, chat: { ...post.chat, id: -1009999999999 } } }, 7, env)).toBeNull();
    expect(channelPostInput({ update_id: 1, message: post }, 7, env)).toBeNull();
    expect(channelPostInput({ update_id: 1, channel_post: post }, 7, env)?.groupKey).toBe('message:12');
  });
});
