import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';
import { clearConfirmedProductChannelPosts } from '@/lib/telegram/product-channel-recovery';

describe.skipIf(!testDbAvailable())('Product channel recovery database', () => {
  const db = () => getTestPool()!;
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(db()); }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  async function fixture() {
    const id = (await db().query("INSERT INTO sebo.produkte(name,slug,preis,aktiv) VALUES ('Ваза',$1,250,false) RETURNING id", [randomUUID()])).rows[0].id as string;
    const postId = (await db().query(`INSERT INTO sebo.telegram_product_posts(produkt_id,chat_id,state,message_id,media_messages)
      VALUES ($1,'test','uncertain',42,'[{"message_id":41,"url":"https://example.test/photo"}]') RETURNING id`, [id])).rows[0].id as string;
    return { id, name: 'Ваза', postIds: [postId], actorId: randomUUID(), intent: 'delete' as const };
  }
  it('archives photo receipts before removing the unique claim and preserves a fresh claim on replay', async () => {
    const input = await fixture();
    await clearConfirmedProductChannelPosts(input);
    const audit = (await db().query("SELECT metadata FROM sebo.audit_log WHERE resource_id=$1 AND action='product.channel_old_posts_confirmed_deleted'", [input.id])).rows[0].metadata;
    expect(audit.posts[0].message_id).toBe(42);
    expect(audit.posts[0].media_messages[0].message_id).toBe(41);
    const fresh = (await db().query("INSERT INTO sebo.telegram_product_posts(produkt_id,chat_id,state,message_id) VALUES ($1,'test','sent',43) RETURNING id", [input.id])).rows[0].id;
    await expect(clearConfirmedProductChannelPosts(input)).rejects.toThrow('изменились');
    expect((await db().query('SELECT id,message_id FROM sebo.telegram_product_posts WHERE produkt_id=$1', [input.id])).rows).toEqual([{ id: fresh, message_id: 43 }]);
  });
  it('rejects an incomplete set without deleting any chat publication', async () => {
    const input = await fixture();
    await db().query("INSERT INTO sebo.telegram_product_posts(produkt_id,chat_id,state) VALUES ($1,'second','sent')", [input.id]);
    await expect(clearConfirmedProductChannelPosts(input)).rejects.toThrow('изменились');
    expect((await db().query('SELECT id FROM sebo.telegram_product_posts WHERE produkt_id=$1', [input.id])).rowCount).toBe(2);
  });
  it('serializes concurrent confirmations so exactly one consumes the old IDs', async () => {
    const input = await fixture();
    const results = await Promise.allSettled([clearConfirmedProductChannelPosts(input), clearConfirmedProductChannelPosts(input)]);
    expect(results.map(result => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await db().query("SELECT id FROM sebo.audit_log WHERE resource_id=$1 AND action='product.channel_old_posts_confirmed_deleted'", [input.id])).rowCount).toBe(1);
  });
  it('rechecks the current saved name under the product lock', async () => {
    const input = await fixture();
    await db().query("UPDATE sebo.produkte SET name='Новая ваза' WHERE id=$1", [input.id]);
    await expect(clearConfirmedProductChannelPosts(input)).rejects.toThrow('Название');
    expect((await db().query('SELECT id FROM sebo.telegram_product_posts WHERE produkt_id=$1', [input.id])).rowCount).toBe(1);
  });
});
