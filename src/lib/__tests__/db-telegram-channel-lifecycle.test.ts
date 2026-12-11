import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';
const m = vi.hoisted(() => ({ auth: vi.fn(), edit: vi.fn() }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: m.auth }));
vi.mock('@/lib/telegram/neuheiten', () => ({ loadBroadcastBotToken: async () => 'test' }));
vi.mock('@/lib/telegram/client', () => ({ editMessageText: m.edit, editMessageCaption: m.edit }));
import { markChannelPostSoldAction } from '@/app/(telegram)/tg/admin/kanal/actions';

describe.skipIf(!testDbAvailable())('Channel sold lifecycle database', () => {
  let admin: string;
  const db = () => getTestPool()!;
  beforeAll(async () => {
    await setupTestSchema(); __setPoolForTesting(db());
    admin = (await db().query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle) VALUES ($1,'test','admin') RETURNING id", [`${randomUUID()}@test.invalid`])).rows[0].id;
  }, 60000);
  beforeEach(() => { m.auth.mockResolvedValue({ id: admin }); m.edit.mockReset(); m.edit.mockResolvedValue(true); });
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  async function fixture(sold = true) {
    const product = (await db().query("INSERT INTO sebo.produkte(name,slug,preis,lagerbestand,verkauft) VALUES ('Ваза',$1,20,$2,$3) RETURNING id", [randomUUID(), sold ? 0 : 1, sold])).rows[0].id;
    const post = (await db().query("INSERT INTO sebo.telegram_product_posts(produkt_id,chat_id,message_id,state,original_content,content_kind) VALUES ($1,'@galerie',123,'sent','Original','photo') RETURNING id", [product])).rows[0].id;
    return { product, post };
  }
  it('serializes concurrent edits and persists the authorized actor once', async () => {
    const { post } = await fixture();
    expect(await Promise.all([markChannelPostSoldAction(post), markChannelPostSoldAction(post)])).toEqual([{ ok: true }, { ok: true }]);
    expect(m.edit).toHaveBeenCalledTimes(1);
    const row = (await db().query('SELECT * FROM sebo.telegram_product_posts WHERE id=$1', [post])).rows[0];
    expect(row.sold_marked_by).toBe(admin); expect(row.sold_marked_at).toBeTruthy(); expect(row.original_content).toBe('Original');
  });
  it('checks current inventory and refuses legacy payloads', async () => {
    const { post, product } = await fixture(false);
    expect((await markChannelPostSoldAction(post)).ok).toBe(false);
    await db().query('UPDATE sebo.produkte SET verkauft=true WHERE id=$1', [product]);
    await db().query('UPDATE sebo.telegram_product_posts SET original_content=NULL WHERE id=$1', [post]);
    expect((await markChannelPostSoldAction(post)).ok).toBe(false); expect(m.edit).not.toHaveBeenCalled();
  });
  it('keeps timeout retryable and reconciles an already edited Telegram message', async () => {
    const { post } = await fixture();
    m.edit.mockRejectedValueOnce(new Error('timeout'));
    expect((await markChannelPostSoldAction(post)).ok).toBe(false);
    expect((await db().query('SELECT sold_last_error FROM sebo.telegram_product_posts WHERE id=$1', [post])).rows[0].sold_last_error).toBeTruthy();
    m.edit.mockRejectedValueOnce(new Error('Bad Request: message is not modified'));
    expect((await markChannelPostSoldAction(post)).ok).toBe(true);
    expect((await db().query('SELECT sold_last_error FROM sebo.telegram_product_posts WHERE id=$1', [post])).rows[0].sold_last_error).toBeNull();
  });
  it('requires exhausted stock and a non-refunded paid order when sold flag is absent', async () => {
    const { post, product } = await fixture(false);
    const order = (await db().query("INSERT INTO sebo.orders(customer_email,total_cents,status,bezahlt_am) VALUES ('paid@test.invalid',2000,'refunded',now()) RETURNING id")).rows[0].id;
    await db().query("INSERT INTO sebo.order_items(order_id,produkt_id,produkt_name,menge,einzelpreis_cents,zeile_total_cents) VALUES ($1,$2,'Ваза',1,2000,2000)", [order, product]);
    await db().query('UPDATE sebo.produkte SET lagerbestand=0 WHERE id=$1', [product]);
    expect((await markChannelPostSoldAction(post)).ok).toBe(false);
    await db().query("UPDATE sebo.orders SET status='paid' WHERE id=$1", [order]);
    await db().query('UPDATE sebo.produkte SET lagerbestand=1 WHERE id=$1', [product]);
    expect((await markChannelPostSoldAction(post)).ok).toBe(false);
    await db().query('UPDATE sebo.produkte SET lagerbestand=0 WHERE id=$1', [product]);
    expect((await markChannelPostSoldAction(post)).ok).toBe(true);
    expect(m.edit).toHaveBeenCalledTimes(1);
  });
});
