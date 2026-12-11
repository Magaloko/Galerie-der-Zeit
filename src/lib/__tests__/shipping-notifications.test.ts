import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ query: vi.fn(), withTransaction: vi.fn() }));
vi.mock('@/lib/db', () => db);
vi.mock('@/lib/site-url', () => ({ getSiteUrl: () => 'https://galerie.test' }));
import { deliverShippingNotification, processPendingShippingNotifications } from '@/lib/shipping/notifications';

let status: string;
let eligible: boolean;
let latest: boolean;
let busy: boolean;
let committed: boolean;
let stale: boolean;
const calls: string[] = [];
const fetchMock = vi.fn();
const eventId = '11111111-1111-4111-8111-111111111111';

beforeEach(() => {
  status = 'pending'; eligible = true; latest = true; busy = false; committed = false; stale = false;
  calls.length = 0;
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => {
    expect(committed).toBe(true);
    return { json: async () => ({ ok: true, result: { message_id: 42, chat: { id: 123 } } }) };
  });
  db.withTransaction.mockImplementation(async (callback) => {
    committed = false;
    const result = await callback({ query: db.query });
    committed = true;
    return result;
  });
  db.query.mockReset();
  db.query.mockImplementation(async (sql: string, params: unknown[] = []) => {
    calls.push(sql);
    if (sql.includes('FOR UPDATE OF o')) return { rows: [{ id: 'order-id', status: 'shipped', order_number: 7, customer_id: 'customer', tracking_nummer: 'AA<&', tracking_url: 'https://post.test/?x=1&y=2', tracking_carrier: 'austrian_post' }] };
    if (sql.includes('FOR UPDATE OF n')) return { rows: [{ event_id: eventId, order_id: 'order-id', status, attempts: 0, kind: 'tracking_updated', new_data: { tracking_nummer: 'AA<&', tracking_url: 'https://post.test/?x=1&y=2', tracking_carrier: 'austrian_post' }, is_latest: latest, stale }] };
    if (sql.includes("status = 'sending'") && sql.includes('SELECT')) return { rows: busy ? [{ event_id: 'another' }] : [] };
    if (sql.includes('FROM sebo.customers')) return { rows: eligible ? [{ chat_id: 123, access_token: 'TOP_SECRET', username: 'gallery_bot' }] : [] };
    if (sql.includes('UPDATE sebo.order_shipping_notifications') && params[1]) status = String(params[1]);
    return { rows: [], rowCount: 1 };
  });
});

describe('shipping notification delivery', () => {
  it('commits claim before send, escapes HTML, and records acknowledged delivery', async () => {
    expect(await deliverShippingNotification(eventId)).toBe('sent');
    const payload = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(payload.text).toContain('Коррекция');
    expect(payload.text).toContain('GDT-0007');
    expect(payload.text).toContain('AA&lt;&amp;');
    expect(payload.reply_markup.inline_keyboard[0][0].web_app.url).toBe('https://galerie.test/tg/orders/order-id');
    expect(calls.findIndex(s => s.includes('FOR UPDATE OF o'))).toBeLessThan(calls.findIndex(s => s.includes('FOR UPDATE OF n')));
    expect(await deliverShippingNotification(eventId)).toBe('sent');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('does not send without a confirmed, opted-in customer and active bot', async () => {
    eligible = false;
    expect(await deliverShippingNotification(eventId)).toBe('unavailable');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(calls.join(' ')).toContain('telegram_verknuepft_am IS NOT NULL');
    expect(calls.join(' ')).toContain('telegram_notifications_aktiv = true');
    expect(calls.join(' ')).toContain("kanal = 'telegram' AND aktiv = true");
  });
  it('supersedes stale snapshots and defers a newer event while an older sender runs', async () => {
    latest = false;
    expect(await deliverShippingNotification(eventId)).toBe('superseded');
    status = 'pending'; latest = true; busy = true;
    expect(await deliverShippingNotification(eventId)).toBe('pending');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('classifies explicit Telegram denial without persisting response secrets', async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ ok: false, error_code: 403, description: 'TOP_SECRET https://api.telegram.org/botTOP_SECRET' }) });
    expect(await deliverShippingNotification(eventId)).toBe('unavailable');
    const writes = db.query.mock.calls.filter(([sql]) => sql.includes('UPDATE')).map(([, params]) => params);
    expect(JSON.stringify(writes)).not.toContain('TOP_SECRET');
  });
  it('marks ambiguous send failures uncertain and never sends those again', async () => {
    fetchMock.mockRejectedValue(new Error('TOP_SECRET network disconnected'));
    expect(await deliverShippingNotification(eventId)).toBe('uncertain');
    expect(await deliverShippingNotification(eventId)).toBe('uncertain');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('requires both message and expected chat IDs in an acknowledgement', async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ ok: true, result: { message_id: 42, chat: { id: 999 } } }) });
    expect(await deliverShippingNotification(eventId)).toBe('uncertain');
    const receipt = db.query.mock.calls.find(([sql]) => sql.includes('telegram_message_id ='))?.[1];
    expect(receipt?.[3]).toBeNull();
    expect(receipt?.[4]).toBeNull();
  });
  it('recovers expired sending claims without another network attempt', async () => {
    status = 'sending'; stale = true;
    expect(await deliverShippingNotification(eventId)).toBe('uncertain');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each(['sent', 'uncertain', 'superseded', 'unavailable'])('never redelivers terminal %s jobs', async terminal => {
    status = terminal;
    expect(await deliverShippingNotification(eventId)).toBe(terminal);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('does not retry failed jobs before their backoff or after their attempt bound', async () => {
    db.query.mockResolvedValue({ rows: [], rowCount: 0 });
    expect((await processPendingShippingNotifications()).candidates).toBe(0);
    const scan = db.query.mock.calls.find(([sql]) => sql.includes('SELECT event_id'))?.[0];
    expect(scan).toContain('attempts <');
    expect(scan).toContain('next_attempt_at <= NOW()');
  });
  it('keeps explicit pending retries durable regardless of previous attempts', async () => {
    db.query.mockResolvedValue({ rows: [], rowCount: 0 });
    await processPendingShippingNotifications();
    const scan = db.query.mock.calls.find(([sql]) => sql.includes('SELECT event_id'))?.[0];
    expect(scan).toContain("WHERE status = 'pending'");
    expect(scan).not.toContain("status = 'pending' AND attempts");
    expect(scan).toContain("status = 'failed' AND attempts < $2 AND next_attempt_at <= NOW()");
  });
});
