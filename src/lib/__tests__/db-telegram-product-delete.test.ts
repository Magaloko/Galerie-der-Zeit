import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';
import { deleteTelegramProduct, ProductDeleteBlocked } from '@/lib/telegram/product-delete';
import { setTelegramProductArchived } from '@/lib/telegram/product-archive';
import { produkteListe,entwuerfeListe,produktAktualisieren } from '@/lib/db/produkte';

describe.skipIf(!testDbAvailable())('Telegram product deletion database', () => {
  const db = () => getTestPool()!;
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(db()); }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  async function product() {
    return (await db().query("INSERT INTO sebo.produkte(name,slug,preis,aktiv) VALUES ('Ваза',$1,250,false) RETURNING id", [randomUUID()])).rows[0].id as string;
  }
  it('deletes an unlinked draft and tolerates retry', async () => {
    const id = await product();
    await deleteTelegramProduct(id, 'Ваза');
    await deleteTelegramProduct(id, 'Ваза');
    expect((await db().query('SELECT id FROM sebo.produkte WHERE id=$1', [id])).rowCount).toBe(0);
  });
  it('archives and restores an active-order product while preserving its order and product relationships', async () => {
    const id = await product();
    const admin = randomUUID();
    const order = (await db().query("INSERT INTO sebo.orders(customer_email,total_cents) VALUES ('archive@example.invalid',25000) RETURNING id")).rows[0].id;
    await db().query("INSERT INTO sebo.order_items(order_id,produkt_id,produkt_name,menge,einzelpreis_cents,zeile_total_cents) VALUES ($1,$2,'Ваза',1,25000,25000)",[order,id]);
    await setTelegramProductArchived(id,'Ваза',true,admin);
    expect((await produkteListe({limit:100})).items.some(p=>p.id===id)).toBe(false);
    expect((await entwuerfeListe()).some(p=>p.id===id)).toBe(false);
    expect((await produkteListe({archiv:true,limit:100})).items.some(p=>p.id===id)).toBe(true);
    expect((await db().query('SELECT produkt_id FROM sebo.order_items WHERE order_id=$1',[order])).rows[0].produkt_id).toBe(id);
    const archived=(await db().query('SELECT aktiv,b2c_mode,lagerbestand,verkauft,meta FROM sebo.produkte WHERE id=$1',[id])).rows[0];
    expect(archived).toMatchObject({aktiv:false,b2c_mode:'hidden',verkauft:false,lagerbestand:1});
    expect(archived.meta.admin_archived_by).toBe(admin);
    await expect(produktAktualisieren(id,{aktiv:true,b2c_mode:'visible'})).rejects.toThrow('архив');
    expect((await db().query('SELECT aktiv,b2c_mode FROM sebo.produkte WHERE id=$1',[id])).rows[0]).toEqual({aktiv:false,b2c_mode:'hidden'});
    await setTelegramProductArchived(id,'Ваза',false,admin);
    expect((await produkteListe({limit:100})).items.some(p=>p.id===id)).toBe(true);
    expect((await produkteListe({archiv:true,limit:100})).items.some(p=>p.id===id)).toBe(false);
    expect((await db().query('SELECT aktiv,b2c_mode FROM sebo.produkte WHERE id=$1',[id])).rows[0]).toEqual({aktiv:false,b2c_mode:'hidden'});
  });
  it('preserves products linked to orders and their item references', async () => {
    const id = await product();
    const order = (await db().query("INSERT INTO sebo.orders(customer_email,total_cents) VALUES ('test@example.invalid',25000) RETURNING id")).rows[0].id;
    await db().query("INSERT INTO sebo.order_items(order_id,produkt_id,produkt_name,menge,einzelpreis_cents,zeile_total_cents) VALUES ($1,$2,'Ваза',1,25000,25000)", [order,id]);
    await expect(deleteTelegramProduct(id,'Ваза')).rejects.toThrow('заказом');
    expect((await db().query('SELECT produkt_id FROM sebo.order_items WHERE order_id=$1', [order])).rows[0].produkt_id).toBe(id);
  });
  it('deletes a product linked only to cancelled unpaid orders while preserving complete order snapshots', async () => {
    const id = await product();
    const order = (await db().query("INSERT INTO sebo.orders(customer_email,total_cents,status,payment_status) VALUES ('cancelled@example.invalid',25000,'cancelled','unpaid') RETURNING id")).rows[0].id;
    const item = (await db().query("INSERT INTO sebo.order_items(order_id,produkt_id,produkt_name,produkt_slug,menge,einzelpreis_cents,zeile_total_cents) VALUES ($1,$2,'Ваза','historic-vase',1,25000,25000) RETURNING id", [order,id])).rows[0].id;
    const before = (await db().query('SELECT to_jsonb(o) AS snapshot FROM sebo.orders o WHERE id=$1',[order])).rows[0].snapshot;
    const itemBefore = (await db().query("SELECT to_jsonb(i)-'produkt_id' AS snapshot FROM sebo.order_items i WHERE id=$1",[item])).rows[0].snapshot;
    await deleteTelegramProduct(id,'Ваза');
    expect((await db().query('SELECT id FROM sebo.produkte WHERE id=$1',[id])).rowCount).toBe(0);
    expect((await db().query('SELECT produkt_id FROM sebo.order_items WHERE id=$1',[item])).rows[0].produkt_id).toBeNull();
    expect((await db().query("SELECT to_jsonb(i)-'produkt_id' AS snapshot FROM sebo.order_items i WHERE id=$1",[item])).rows[0].snapshot).toEqual(itemBefore);
    expect((await db().query('SELECT to_jsonb(o) AS snapshot FROM sebo.orders o WHERE id=$1',[order])).rows[0].snapshot).toEqual(before);
  });
  it.each(['partial','paid','refunded','pending'])('keeps a cancelled order product with payment status %s', async paymentStatus => {
    const id = await product();
    const order = (await db().query("INSERT INTO sebo.orders(customer_email,total_cents,status,payment_status) VALUES ('payment@example.invalid',25000,'cancelled',$1) RETURNING id",[paymentStatus])).rows[0].id;
    await db().query("INSERT INTO sebo.order_items(order_id,produkt_id,produkt_name,menge,einzelpreis_cents,zeile_total_cents) VALUES ($1,$2,'Ваза',1,25000,25000)",[order,id]);
    await expect(deleteTelegramProduct(id,'Ваза')).rejects.toThrow('заказом');
    expect((await db().query('SELECT id FROM sebo.produkte WHERE id=$1',[id])).rowCount).toBe(1);
  });
  it('keeps a cancelled unpaid order product when an external checkout session can still receive payment', async () => {
    const id = await product();
    const order = (await db().query("INSERT INTO sebo.orders(customer_email,total_cents,status,payment_status,stripe_session_id) VALUES ('checkout@example.invalid',25000,'cancelled','unpaid','cs_still_live') RETURNING id")).rows[0].id;
    await db().query("INSERT INTO sebo.order_items(order_id,produkt_id,produkt_name,menge,einzelpreis_cents,zeile_total_cents) VALUES ($1,$2,'Ваза',1,25000,25000)",[order,id]);
    await expect(deleteTelegramProduct(id,'Ваза')).rejects.toThrow('платёжные данные');
  });
  it('preserves channel-linked products', async () => {
    const id = await product();
    await db().query("INSERT INTO sebo.telegram_product_posts(produkt_id,chat_id,state) VALUES ($1,'test','sent')", [id]);
    await expect(deleteTelegramProduct(id,'Ваза')).rejects.toThrow('канале');
    expect((await db().query('SELECT id FROM sebo.produkte WHERE id=$1', [id])).rowCount).toBe(1);
  });
  it('preserves channel import provenance and explains that the product must be hidden', async () => {
    const id = await product();
    const account = (await db().query("INSERT INTO sebo.kanal_konten(kanal) VALUES ('telegram') RETURNING id")).rows[0].id;
    const draft = (await db().query("INSERT INTO sebo.telegram_channel_drafts(account_id,chat_id,group_key,produkt_id) VALUES ($1,'-1001234567890','message:1',$2) RETURNING id", [account,id])).rows[0].id;
    await db().query("INSERT INTO sebo.produktbilder(produkt_id,url) VALUES ($1,'https://example.test/preserved.webp')", [id]);
    await expect(deleteTelegramProduct(id,'Ваза')).rejects.toBeInstanceOf(ProductDeleteBlocked);
    await expect(deleteTelegramProduct(id,'Ваза')).rejects.toThrow('Скрыть');
    expect((await db().query('SELECT produkt_id FROM sebo.telegram_channel_drafts WHERE id=$1',[draft])).rows[0].produkt_id).toBe(id);
    expect((await db().query('SELECT id FROM sebo.produkte WHERE id=$1',[id])).rowCount).toBe(1);
    expect((await db().query('SELECT id FROM sebo.produktbilder WHERE produkt_id=$1',[id])).rowCount).toBe(1);
  });
  it('checks orders committed by a transaction that held the product lock first', async () => {
    const id = await product();
    const client = await db().connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM sebo.produkte WHERE id=$1 FOR UPDATE', [id]);
      const order = (await client.query("INSERT INTO sebo.orders(customer_email,total_cents) VALUES ('race@example.invalid',25000) RETURNING id")).rows[0].id;
      await client.query("INSERT INTO sebo.order_items(order_id,produkt_id,produkt_name,menge,einzelpreis_cents,zeile_total_cents) VALUES ($1,$2,'Ваза',1,25000,25000)", [order,id]);
      const deletion = expect(deleteTelegramProduct(id,'Ваза')).rejects.toThrow('заказом');
      await client.query('COMMIT');
      await deletion;
    } finally { await client.query('ROLLBACK'); client.release(); }
  });
});
