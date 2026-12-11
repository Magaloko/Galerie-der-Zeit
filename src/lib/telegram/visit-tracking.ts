import type { TelegramUpdate } from './client';
import { eventLoggen } from '@/lib/db/crm';
import { customerByTelegramChatId } from '@/lib/db/customer-telegram';
import { benutzerByTelegramChatId } from './role-resolver';
import { webhookEventReserveOnce, webhookEventMarkProcessed } from '@/lib/db/webhook-events';
import { parseProductStart } from './navigation';

// Only fixed, public source names may reach CRM; arbitrary start values can be
// single-use account-link credentials. Never persist the incoming update.
const CAMPAIGN_SOURCES = new Set(['instagram', 'facebook', 'channel', 'website']);

/** Call only after webhook secret verification. Metrics must never fail the bot.
 * ReserveOnce intentionally provides at-most-once intake per bot/update: a crash
 * or insert failure after reservation may lose a visit, but cannot count twice.
 * We never release/reclaim reservations, including when finalization fails.
 */
export async function trackBotStart(update: TelegramUpdate, kontoId: number): Promise<void> {
  const msg = update.message;
  const from = msg?.from;
  if (!msg || msg.chat.type !== 'private' || !from || from.is_bot !== false
    || !Number.isSafeInteger(from.id) || from.id <= 0 || from.id !== msg.chat.id
    || !Number.isSafeInteger(update.update_id) || update.update_id < 0
    || !/^\/start(?:\s|$)/.test(msg.text?.trim() ?? '')) return;
  try {
    // Lookup failures skip metrics, rather than misclassifying an admin as a guest.
    if (await benutzerByTelegramChatId(msg.chat.id, { throwOnError: true })) return;
    const customer = await customerByTelegramChatId(msg.chat.id);
    const param = msg.text!.trim().slice('/start'.length).trim().split(/\s+/)[0];
    const source = CAMPAIGN_SOURCES.has(param) ? param : undefined;
    const name = [from.first_name, from.last_name].filter(Boolean).join(' ').slice(0, 256);
    const daten = {
      telegram_id: String(from.id),
      ...(from.username ? { telegram_username: from.username.slice(0, 64) } : {}),
      ...(name ? { telegram_name: name } : {}),
      entry: parseProductStart(param) ? 'product' : source ? 'campaign' : 'direct',
      ...(source ? { source } : {}),
    };
    const eventId = `bot_started:${kontoId}:${update.update_id}`;
    if (!await webhookEventReserveOnce('telegram', eventId, 'bot_started', {})) return;
    await eventLoggen({ customer_id: customer?.id, typ: 'bot_started', quelle: 'telegram', daten });
    await webhookEventMarkProcessed('telegram', eventId);
  } catch {
    // Keep credentials / identity / incoming text out of diagnostic output.
    console.warn('[tg bot-start visit] metrics unavailable');
  }
}
