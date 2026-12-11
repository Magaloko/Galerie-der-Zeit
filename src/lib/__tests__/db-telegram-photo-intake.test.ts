import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';
const m = vi.hoisted(() => ({ image: vi.fn(), send: vi.fn() }));
vi.mock('@/lib/storage/upload', () => ({ bildVerarbeiten: m.image }));
vi.mock('@/lib/telegram/client', () => ({
  getFile: async (token: string, id: string) => ({ file_path: `${id}.jpg` }),
  downloadTelegramFile: async () => Buffer.from('test image'),
  sendMessage: m.send,
  sendChatAction: async () => {},
}));
import { produktAusFotoErstellen, retryAdminFoto } from '@/lib/telegram/produkt-erstellung';
import { publishReviewedTelegramProduct } from '@/lib/telegram/product-publication';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const image = () => ({ url: `/test/${randomUUID()}.jpg`, format: 'jpeg', dateigroesse: 12, breite: 10, hoehe: 10 });

describe.skipIf(!testDbAvailable())('Telegram photo intake database', () => {
  const db = () => getTestPool()!;
  let admin: string;
  let category: number;
  let nextMessage = 1;
  beforeAll(async () => {
    await setupTestSchema();
    __setPoolForTesting(db());
    admin = (await db().query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle) VALUES ($1,'test','admin') RETURNING id", [`${randomUUID()}@test.invalid`])).rows[0].id;
    category = (await db().query("INSERT INTO sebo.kategorien(name,slug) VALUES ('Test',$1) RETURNING id", [randomUUID()])).rows[0].id;
  }, 60000);
  beforeEach(() => {
    m.image.mockReset(); m.image.mockImplementation(async () => image());
    m.send.mockReset(); m.send.mockResolvedValue({ message_id: 1 });
  });
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  function options(album?: string, caption: string | null = 'Ваза\n250 EUR\nФарфор') {
    return { botToken: '424242:test-only', chatId: 99, messageId: nextMessage++, benutzerId: admin,
      photos: [{ file_id: randomUUID(), width: 10, height: 10 }], caption, mediaGroupId: album };
  }
  async function photoIds(id: string): Promise<string[]> {
    return (await db().query('SELECT id FROM sebo.produktbilder WHERE produkt_id=$1 ORDER BY id', [id])).rows.map(row => row.id);
  }
  async function ready(id: string) {
    await db().query('UPDATE sebo.produkte SET kategorie_id=$2 WHERE id=$1', [id, category]);
  }
  async function receiptFor(messageId: number) {
    return (await db().query('SELECT * FROM sebo.tg_photo_receipts WHERE bot_id=$1 AND chat_id=99 AND message_id=$2', ['424242', messageId])).rows[0];
  }
  it('commits exactly one product and photo for concurrent duplicate deliveries', async () => {
    const opts = options();
    const results = await Promise.all([produktAusFotoErstellen(opts), produktAusFotoErstellen(opts)]);
    expect(results.every(r => r.ok)).toBe(true);
    if (!results[0].ok || !results[1].ok) throw new Error('Intake failed');
    expect(results[0].produktId).toBe(results[1].produktId);
    expect(await photoIds(results[0].produktId)).toHaveLength(1);
    const receipt = await receiptFor(opts.messageId);
    expect(receipt.status).toBe('done');
    const groups = await db().query('SELECT * FROM sebo.tg_photo_groups WHERE id=$1', [receipt.group_id]);
    expect(groups.rows).toHaveLength(1);
    expect(groups.rows[0].produkt_id).toBe(results[0].produktId);
    const product = (await db().query('SELECT aktiv,b2c_mode,preis,waehrung FROM sebo.produkte WHERE id=$1', [results[0].produktId])).rows[0];
    expect(product).toMatchObject({ aktiv: false, b2c_mode: 'hidden', waehrung: 'EUR' });
    expect(Number(product.preis)).toBe(250);
  });
  it('serializes concurrent album items into one draft with two ordered photos', async () => {
    const album = randomUUID();
    const results = await Promise.all([produktAusFotoErstellen(options(album)), produktAusFotoErstellen(options(album, null))]);
    if (!results[0].ok || !results[1].ok) throw new Error('Album intake failed');
    expect(results[0].produktId).toBe(results[1].produktId);
    const photos = (await db().query('SELECT sortierung,ist_hauptbild FROM sebo.produktbilder WHERE produkt_id=$1 ORDER BY sortierung', [results[0].produktId])).rows;
    expect(photos).toEqual([{ sortierung: 0, ist_hauptbild: true }, { sortierung: 1, ist_hauptbild: false }]);
    const counts = await db().query("SELECT COUNT(*)::int AS total FROM sebo.tg_photo_receipts r JOIN sebo.tg_photo_groups g ON g.id=r.group_id WHERE g.produkt_id=$1 AND r.status='done'", [results[0].produktId]);
    expect(counts.rows[0].total).toBe(2);
  });
  it('applies a later caption to the existing untouched album draft', async () => {
    const album = randomUUID();
    const first = await produktAusFotoErstellen(options(album, null));
    if (!first.ok) throw new Error(first.error);
    const second = await produktAusFotoErstellen(options(album));
    expect(second).toMatchObject({ ok: true, produktId: first.produktId, name: 'Ваза', preis: 250, waehrung: 'EUR' });
    const row = (await db().query('SELECT beschreibung FROM sebo.produkte WHERE id=$1', [first.produktId])).rows[0];
    expect(row.beschreibung).toBe('Фарфор');
  });
  it('blocks publication during an arriving photo, then rejects stale review and publishes the refreshed gallery', async () => {
    const album = randomUUID();
    const first = await produktAusFotoErstellen(options(album));
    if (!first.ok) throw new Error(first.error);
    await ready(first.produktId);
    const reviewed = await photoIds(first.produktId);
    const entered = deferred(); const release = deferred();
    m.image.mockImplementationOnce(async () => { entered.resolve(); await release.promise; return image(); });
    const arriving = produktAusFotoErstellen(options(album, null));
    await entered.promise; // Receipt is committed, image processing has not finished.
    try {
      await expect(publishReviewedTelegramProduct(first.produktId, reviewed)).rejects.toThrow('обрабатываются');
    } finally { release.resolve(); }
    expect((await arriving).ok).toBe(true);
    await expect(publishReviewedTelegramProduct(first.produktId, reviewed)).rejects.toThrow('Фото изменились');
    await publishReviewedTelegramProduct(first.produktId, await photoIds(first.produktId));
    const row = (await db().query('SELECT aktiv,b2c_mode,lagerbestand,verkauft,veroeffentlicht_am FROM sebo.produkte WHERE id=$1', [first.produktId])).rows[0];
    expect(row).toMatchObject({ aktiv: true, b2c_mode: 'visible', lagerbestand: 1, verkauft: false });
    expect(row.veroeffentlicht_am).toBeTruthy();
  });
  it('retains post-publication photos for retry, then retries the same receipt without duplicates', async () => {
    const album = randomUUID();
    const first = await produktAusFotoErstellen(options(album));
    if (!first.ok) throw new Error(first.error);
    await ready(first.produktId);
    await publishReviewedTelegramProduct(first.produktId, await photoIds(first.produktId));
    const later = options(album, null);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    let result;
    try { result = await produktAusFotoErstellen(later); } finally { log.mockRestore(); }
    expect(result).toMatchObject({ ok: false });
    expect(await photoIds(first.produktId)).toHaveLength(1);
    const receipt = await receiptFor(later.messageId);
    expect(receipt.status).toBe('failed');
    await db().query("UPDATE sebo.produkte SET aktiv=false,b2c_mode='hidden' WHERE id=$1", [first.produktId]);
    const retry = { botToken: later.botToken, chatId: later.chatId, benutzerId: admin, receiptId: receipt.id };
    await Promise.all([retryAdminFoto(retry), retryAdminFoto(retry)]);
    expect(await photoIds(first.produktId)).toHaveLength(2);
    expect((await receiptFor(later.messageId)).status).toBe('done');
    await retryAdminFoto(retry);
    expect(await photoIds(first.produktId)).toHaveLength(2);
  });
  it('keeps a deleted-product tombstone instead of recreating on redelivery', async () => {
    const opts = options();
    const first = await produktAusFotoErstellen(opts);
    if (!first.ok) throw new Error(first.error);
    const receipt = await receiptFor(opts.messageId);
    await db().query('DELETE FROM sebo.produkte WHERE id=$1', [first.produktId]);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    let result;
    try { result = await produktAusFotoErstellen(opts); } finally { log.mockRestore(); }
    expect(result).toMatchObject({ ok: false });
    if (result.ok) throw new Error('Deleted product was recreated');
    expect(result.receiptId).toBeUndefined();
    expect(result.error).toContain('удалён');
    const group = (await db().query('SELECT produkt_id FROM sebo.tg_photo_groups WHERE id=$1', [receipt.group_id])).rows[0];
    expect(group.produkt_id).toBe(first.produktId);
    expect((await db().query('SELECT id FROM sebo.produkte WHERE id=$1', [first.produktId])).rows).toHaveLength(0);
  });
});
