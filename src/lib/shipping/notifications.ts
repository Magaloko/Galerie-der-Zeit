import { randomUUID } from 'node:crypto';
import { query, withTransaction } from '@/lib/db';
import { getSiteUrl } from '@/lib/site-url';
import { escapeHtml } from '@/lib/utils/escape-html';
import type { ShippingNotificationStatus } from './types';

const MAX_ATTEMPTS = 5;
type Tracking = { tracking_nummer: string | null; tracking_url: string | null; tracking_carrier: string | null };
interface Order extends Tracking { id: string; status: string; order_number: number; customer_id: string | null }
interface Job { event_id: string; order_id: string; status: ShippingNotificationStatus; attempts: number; kind: string; new_data: Tracking; is_latest: boolean; stale: boolean }
interface Recipient { chat_id: number; access_token: string; username: string | null }
interface Claim { job: Job; order: Order; recipient: Recipient; token: string }
interface Outcome { status: ShippingNotificationStatus; error: string | null; messageId?: number; chatId?: number }

function httpsUrl(value: string | null): string | null {
  try { const url = new URL(value ?? ''); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; } catch { return null; }
}

/** Only a positive Telegram acknowledgement is a delivery receipt. Never store provider descriptions. */
async function send(claim: Claim): Promise<Outcome> {
  const { job, order, recipient } = claim;
  const trackingUrl = httpsUrl(order.tracking_url);
  const orderUrl = httpsUrl(`${getSiteUrl().replace(/\/$/, '')}/tg/orders/${encodeURIComponent(order.id)}`);
  if (!trackingUrl || !orderUrl) return { status: 'unavailable', error: 'Secure shipping link unavailable' };
  const carrier = order.tracking_carrier === 'austrian_post' ? 'Österreichische Post' : 'Другой перевозчик';
  const text = `${job.kind === 'tracking_updated' ? '✏️ Коррекция данных отправления' : '📦 Заказ отправлен'}\n\n` +
    `${escapeHtml(`GDT-${String(order.order_number).padStart(4, '0')}`)}\n` +
    `${escapeHtml(carrier)}\nНомер отслеживания: <code>${escapeHtml(order.tracking_nummer ?? '')}</code>\n` +
    `<a href="${escapeHtml(trackingUrl)}">Отследить посылку</a>`;
  try {
    const response = await fetch(`https://api.telegram.org/bot${recipient.access_token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({ chat_id: recipient.chat_id, text, parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: 'Мой заказ', web_app: { url: orderUrl } }]] } }),
    });
    const data: unknown = await response.json();
    if (data && typeof data === 'object' && 'ok' in data) {
      const body = data as { ok: unknown; error_code?: unknown; result?: { message_id?: unknown; chat?: { id?: unknown } } };
      if (body.ok === false) {
        const code = typeof body.error_code === 'number' && Number.isInteger(body.error_code) ? body.error_code : 0;
        return { status: [401, 403].includes(code) ? 'unavailable' : 'failed', error: `Telegram rejected shipment notification (${code})` };
      }
      const id = body.result?.message_id;
      const chatId = body.result?.chat?.id;
      if (body.ok === true && typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && chatId === recipient.chat_id) {
        return { status: 'sent', error: null, messageId: id, chatId: recipient.chat_id };
      }
    }
    return { status: 'uncertain', error: 'Telegram acknowledgement could not be verified' };
  } catch {
    return { status: 'uncertain', error: 'Telegram delivery acknowledgement unavailable' };
  }
}

export async function deliverShippingNotification(eventId: string): Promise<ShippingNotificationStatus> {
  let claim: Claim | null = null;
  try {
    const result = await withTransaction<Claim | ShippingNotificationStatus>(async (client) => {
      // Every shipping writer locks the order first. Never hold either lock during HTTP.
      const order = (await client.query<Order>(`SELECT o.* FROM sebo.orders o
        WHERE o.id = (SELECT order_id FROM sebo.order_shipping_notifications WHERE event_id = $1)
        FOR UPDATE OF o`, [eventId])).rows[0];
      if (!order) return 'unavailable';
      const job = (await client.query<Job>(`SELECT n.*, e.kind, e.new_data,
        (e.id = (SELECT id FROM sebo.order_shipping_events WHERE order_id = n.order_id ORDER BY created_at DESC, id DESC LIMIT 1)) AS is_latest,
        (n.claimed_at < NOW() - INTERVAL '5 minutes') AS stale
        FROM sebo.order_shipping_notifications n JOIN sebo.order_shipping_events e ON e.id = n.event_id
        WHERE n.event_id = $1 FOR UPDATE OF n`, [eventId])).rows[0];
      if (!job) return 'unavailable';
      const update = async (status: ShippingNotificationStatus, error: string | null) => {
        await client.query(`UPDATE sebo.order_shipping_notifications SET status = $2, last_error = $3, updated_at = NOW() WHERE event_id = $1`, [eventId, status, error]);
        return status;
      };
      if (job.status === 'sending') return job.stale ? update('uncertain', 'Delivery claim expired without acknowledgement') : 'sending';
      if (['sent', 'uncertain', 'superseded', 'unavailable'].includes(job.status)) return job.status;
      if (!job.is_latest || ['cancelled', 'refunded'].includes(order.status) ||
        !['tracking_nummer', 'tracking_url', 'tracking_carrier'].every(key => order[key as keyof Tracking] === job.new_data[key as keyof Tracking])) {
        return update('superseded', 'Shipment details have changed');
      }
      if ((await client.query(`SELECT event_id FROM sebo.order_shipping_notifications WHERE order_id = $1 AND status = 'sending'`, [order.id])).rows.length) return job.status;
      if (job.status === 'failed') {
        const retry = await client.query(`SELECT event_id FROM sebo.order_shipping_notifications WHERE event_id = $1 AND attempts < $2 AND next_attempt_at <= NOW()`, [eventId, MAX_ATTEMPTS]);
        if (!retry.rows.length) return 'failed';
      }
      const recipient = (await client.query<Recipient>(`SELECT c.telegram_chat_id AS chat_id, k.access_token, k.username
        FROM sebo.customers c JOIN LATERAL (
          SELECT access_token, username FROM sebo.kanal_konten WHERE kanal = 'telegram' AND aktiv = true AND access_token IS NOT NULL
          ORDER BY id DESC LIMIT 1
        ) k ON true WHERE c.id = $1 AND c.telegram_chat_id IS NOT NULL
          AND c.telegram_verknuepft_am IS NOT NULL AND c.telegram_notifications_aktiv = true`, [order.customer_id])).rows[0];
      if (!recipient || !recipient.access_token.trim() || !Number.isSafeInteger(recipient.chat_id) || recipient.chat_id <= 0) return update('unavailable', 'Confirmed Telegram recipient or active bot unavailable');
      const token = randomUUID();
      await client.query(`UPDATE sebo.order_shipping_notifications SET status = $2, claim_token = $3, claimed_at = NOW(),
        attempts = attempts + 1, last_error = NULL, updated_at = NOW() WHERE event_id = $1`, [eventId, 'sending', token]);
      return { job, order, recipient, token };
    });
    if (typeof result === 'string') return result;
    claim = result;
    const outcome = await send(claim);
    const saved = await query(`UPDATE sebo.order_shipping_notifications SET status = $2, last_error = $3,
      telegram_message_id = $4, telegram_chat_id = $5, sent_at = CASE WHEN $2 = 'sent' THEN NOW() ELSE NULL END,
      next_attempt_at = CASE WHEN $2 = 'failed' THEN NOW() + LEAST(3600, 60 * POWER(2, LEAST(attempts, 6))) * INTERVAL '1 second' ELSE next_attempt_at END,
      updated_at = NOW() WHERE event_id = $1 AND status = 'sending' AND claim_token = $6`,
    [eventId, outcome.status, outcome.error, outcome.messageId ?? null, outcome.chatId ?? null, claim.token]);
    return saved.rowCount === 1 ? outcome.status : 'uncertain';
  } catch {
    // A committed claim might already have reached Telegram: do not retry it automatically.
    // Stale-claim recovery persists uncertain if this result write could not be completed.
    return claim ? 'uncertain' : 'failed';
  }
}

export interface ShippingNotificationBatchResult {
  candidates: number;
  sent: number;
  pending: number;
  sending: number;
  failed: number;
  uncertain: number;
  unavailable: number;
  superseded: number;
}

export async function processPendingShippingNotifications(limit = 20): Promise<ShippingNotificationBatchResult> {
  const result: ShippingNotificationBatchResult = { candidates: 0, sent: 0, pending: 0, sending: 0, failed: 0, uncertain: 0, unavailable: 0, superseded: 0 };
  const boundedLimit = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.floor(limit))) : 20;
  // Pending is a durable grant (including explicit retries above the automatic bound).
  // Only failed jobs are subject to the automatic retry cap and backoff.
  // Expired claims are selected too; deliver locks their order before changing them to uncertain.
  const candidates = await query<{ event_id: string }>(`SELECT event_id FROM sebo.order_shipping_notifications
    WHERE status = 'pending'
       OR (status = 'failed' AND attempts < $2 AND next_attempt_at <= NOW())
       OR (status = 'sending' AND claimed_at < NOW() - INTERVAL '5 minutes')
    ORDER BY CASE WHEN status = 'sending' THEN 0 ELSE 1 END, created_at, event_id LIMIT $1`, [boundedLimit, MAX_ATTEMPTS]);
  result.candidates = candidates.rows.length;
  for (const row of candidates.rows) result[await deliverShippingNotification(row.event_id)] += 1;
  return result;
}
