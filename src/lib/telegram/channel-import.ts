import type { TelegramUpdate } from './client';

type Env = Record<string, string | undefined>;

/** Suggestions only. No bare numbers, locale guessing, dollar-symbol currency or AI. */
export function captionSuggestion(captions: Array<string | null>) {
  const distinct = [...new Set(captions.filter((s): s is string => !!s?.trim()))];
  const description = distinct.join('\n\n');
  const matches = description.split('\n').map(line => line.trim().match(/^(?:(?:Цена|Preis|Price):\s*)?([1-9]\d{0,7}(?:[.,]\d{1,2})?)\s+(KZT|EUR|USD|RUB)$/i)).filter(m => m !== null);
  return {
    name: (distinct[0]?.split('\n')[0] ?? '').slice(0, 200), description,
    price: distinct.length === 1 && matches.length === 1 ? matches[0][1].replace(',', '.') : null,
    currency: distinct.length === 1 && matches.length === 1 ? matches[0][2].toUpperCase() : null,
    conflict: distinct.length > 1,
  };
}
export function channelImportConfig(env: Env = process.env): { chatId: string; accountId: number } | null {
  const chatId = env.TELEGRAM_CHANNEL_IMPORT_CHAT_ID ?? '';
  const account = env.TELEGRAM_CHANNEL_IMPORT_ACCOUNT_ID ?? '';
  if (env.TELEGRAM_CHANNEL_IMPORT_ENABLED !== 'true' || !/^-100[1-9]\d{5,12}$/.test(chatId)
      || !Number.isSafeInteger(Number(chatId)) || !/^[1-9]\d*$/.test(account)
      || !Number.isSafeInteger(Number(account))) return null;
  return { chatId, accountId: Number(account) };
}

export interface ChannelPostInput {
  accountId: number; chatId: string; groupKey: string; messageId: number;
  updateId: number; sourceVersion: number; caption: string | null;
  fileId: string | null; fileUniqueId: string | null;
}

/** Only this exact configured channel on this exact authenticated webhook account. */
export function channelPostInput(update: TelegramUpdate, accountId: number, env: Env = process.env): ChannelPostInput | null {
  const config = channelImportConfig(env);
  const msg = update.edited_channel_post ?? update.channel_post;
  if (!config || config.accountId !== accountId || !msg || msg.chat?.type !== 'channel'
      || !Number.isSafeInteger(msg.chat.id) || String(msg.chat.id) !== config.chatId
      || !Number.isSafeInteger(update.update_id) || update.update_id < 0
      || !Number.isSafeInteger(msg.message_id) || msg.message_id <= 0
      || !Number.isSafeInteger(msg.edit_date ?? msg.date) || (msg.edit_date ?? msg.date) <= 0) return null;
  if (msg.media_group_id !== undefined && !/^\d{1,64}$/.test(msg.media_group_id)) return null;
  // Keep unsupported media as an explicit missing-photo draft; never infer an image.
  const photos = Array.isArray(msg.photo) ? msg.photo : [];
  const photo = photos.filter(p => typeof p.file_id === 'string' && typeof p.file_unique_id === 'string'
    && p.width > 0 && p.height > 0).sort((a, b) => b.width * b.height - a.width * a.height)[0];
  return {
    accountId, chatId: config.chatId, groupKey: msg.media_group_id ? `album:${msg.media_group_id}` : `message:${msg.message_id}`,
    messageId: msg.message_id, updateId: update.update_id, sourceVersion: msg.edit_date ?? msg.date,
    caption: typeof (msg.caption ?? msg.text) === 'string' ? (msg.caption ?? msg.text)!.slice(0, 16384) : null,
    fileId: photo?.file_id ?? null, fileUniqueId: photo?.file_unique_id ?? null,
  };
}
