import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from './test-db';
import { __setPoolForTesting } from '@/lib/db';
import { customerAusTelegramErstellen, customerEmailHinzufuegen } from '@/lib/db/customer-telegram';
import { claimInitiieren, claimBestaetigen } from '@/lib/db/customer-telegram-claim';
import { wunschlisteProdukte, wunschlisteHinzufuegen, wunschlisteIds } from '@/lib/db/wunschliste';
import { emailConfirmationEinloesen, passwortResetTokenSetzen, passwortResetEinloesen } from '@/lib/db/customer-auth';

describe.skipIf(!testDbAvailable())('customer launch audit (isolated PostgreSQL)', () => {
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(getTestPool()); }, 120000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  const db = () => getTestPool()!;
  const create = (chatId: number) => customerAusTelegramErstellen({ chatId, username: 'audit', vorname: 'Audit' });
  it('creates one passwordless customer under concurrent registration, without an email or admin role', async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => create(801001)));
    expect(new Set(results.map(c => c.id)).size).toBe(1);
    expect(results[0]).toMatchObject({ email: null, passwort_hash: null, customer_type: 'b2c', telegram_chat_id: 801001 });
  });
  it('does not let email-add replace the login email of an existing linked account', async () => {
    const c = await create(801002);
    const pending = await customerEmailHinzufuegen(c.id, 'original@audit.test');
    const token = (pending as { token?: string }).token;
    expect((await db().query('SELECT email FROM sebo.customers WHERE id=$1', [c.id])).rows[0].email).toBeNull();
    expect(token).toBeTruthy();
    expect(await emailConfirmationEinloesen(token!)).toBe(c.id);
    expect((await customerEmailHinzufuegen(c.id, 'replacement@audit.test')).ok).toBe(false);
    expect((await db().query('SELECT email FROM sebo.customers WHERE id=$1', [c.id])).rows[0].email).toBe('original@audit.test');
  });
  it('does not invalidate an already verified email on idempotent repeated submission', async () => {
    const c = await create(801003);
    const pending = await customerEmailHinzufuegen(c.id, 'verified@audit.test');
    await emailConfirmationEinloesen((pending as { token: string }).token);
    expect((await customerEmailHinzufuegen(c.id, 'verified@audit.test')).ok).toBe(true);
    expect((await db().query('SELECT email_bestaetigt_am FROM sebo.customers WHERE id=$1', [c.id])).rows[0].email_bestaetigt_am).not.toBeNull();
  });
  it('links existing website account only after single-use email proof and merges the Telegram registration', async () => {
    const source = await create(801004);
    const target = (await db().query("INSERT INTO sebo.customers(email) VALUES ('claim@audit.test') RETURNING id")).rows[0];
    const claim = await claimInitiieren('claim@audit.test', 801004, 'audit');
    expect(claim.ok).toBe(true); if (!claim.ok) throw new Error('claim not created');
    expect((await db().query('SELECT telegram_chat_id FROM sebo.customers WHERE id=$1', [target.id])).rows[0].telegram_chat_id).toBeNull();
    expect(await claimBestaetigen(claim.token)).toBe(target.id);
    expect(await claimBestaetigen(claim.token)).toBeNull();
    expect((await db().query('SELECT id FROM sebo.customers WHERE id=$1', [source.id])).rows).toHaveLength(0);
    expect((await db().query('SELECT telegram_chat_id FROM sebo.customers WHERE id=$1', [target.id])).rows[0].telegram_chat_id).toBe(801004);
  });
  it('rejects expired claim and does not silently merge an existing account with an email', async () => {
    const c = await create(801005);
    const pending = await customerEmailHinzufuegen(c.id, 'busy@audit.test');
    await emailConfirmationEinloesen((pending as { token: string }).token);
    await db().query("INSERT INTO sebo.customers(email) VALUES ('target@audit.test')");
    expect(await claimInitiieren('target@audit.test', 801005, null)).toMatchObject({ ok: false, error: 'chat-id-busy' });
    const claim = await claimInitiieren('target@audit.test', 801006, null);
    if (!claim.ok) throw new Error('claim not created');
    await db().query("UPDATE sebo.customers SET telegram_claim_expires_at=now()-interval '1 second' WHERE email='target@audit.test'");
    expect(await claimBestaetigen(claim.token)).toBeNull();
  });
  it.each([null, 'legacy-password-hash'])('revokes an unverified Telegram binding when the true email owner recovers it (old password: %s)', async previousPassword => {
    const c = await create(previousPassword ? 801027 : 801007);
    const email = previousPassword ? 'legacy-password@audit.test' : 'legacy-passwordless@audit.test';
    await db().query("UPDATE sebo.customers SET email=$2,passwort_hash=$3 WHERE id=$1", [c.id, email, previousPassword]);
    const token = await passwortResetTokenSetzen(email);
    expect(await passwortResetEinloesen(token!, 'synthetic-new-password-hash')).toBe(true);
    const row = (await db().query('SELECT telegram_chat_id,email_bestaetigt_am FROM sebo.customers WHERE id=$1', [c.id])).rows[0];
    expect(row.telegram_chat_id).toBeNull(); expect(row.email_bestaetigt_am).not.toBeNull();
  });
  it('preserves favourites, checkout sessions, service cases, VIP membership and loyalty when linking', async () => {
    const source = await create(801008);
    const target = (await db().query("INSERT INTO sebo.customers(email) VALUES ('merge-full@audit.test') RETURNING id")).rows[0];
    await db().query("INSERT INTO sebo.loyalty_points_history(customer_id,points_change,reason) VALUES ($1,600,'bonus')", [source.id]);
    await db().query('UPDATE sebo.customers SET loyalty_points=600 WHERE id=$1', [source.id]);
    const member = (await db().query('INSERT INTO sebo.vip_memberships(customer_id) VALUES ($1) RETURNING id', [source.id])).rows[0];
    const session = (await db().query('INSERT INTO sebo.telegram_checkout_sessions(customer_id,telegram_chat_id) VALUES ($1,801008) RETURNING id', [source.id])).rows[0];
    const support = (await db().query("INSERT INTO sebo.support_cases(customer_id,title) VALUES ($1,'Audit case') RETURNING id", [source.id])).rows[0];
    const message = (await db().query("INSERT INTO sebo.support_case_messages(case_id,recipient_customer_id,body) VALUES ($1,$2,'Audit message') RETURNING id", [support.id, source.id])).rows[0];
    const product = (await db().query("INSERT INTO sebo.produkte(name,slug,preis,aktiv,b2c_mode,veroeffentlicht_am) VALUES ('Merge favourite',$1,100,true,'visible',now()) RETURNING id", [randomUUID()])).rows[0];
    await wunschlisteHinzufuegen(`customer:${source.id}`, product.id);
    const claim = await claimInitiieren('merge-full@audit.test', 801008, null);
    if (!claim.ok) throw new Error('claim not created');
    expect(await claimBestaetigen(claim.token)).toBe(target.id);
    const c = (await db().query('SELECT loyalty_points,loyalty_points_lifetime,loyalty_level FROM sebo.customers WHERE id=$1', [target.id])).rows[0];
    expect(c).toMatchObject({ loyalty_points: 600, loyalty_points_lifetime: 600, loyalty_level: 'gold' });
    for (const [table, id, column] of [['vip_memberships', member.id, 'customer_id'], ['telegram_checkout_sessions', session.id, 'customer_id'], ['support_cases', support.id, 'customer_id'], ['support_case_messages', message.id, 'recipient_customer_id']]) {
      expect((await db().query(`SELECT ${column} AS owner FROM sebo.${table} WHERE id=$1`, [id])).rows[0]?.owner).toBe(target.id);
    }
    expect(await wunschlisteIds(`customer:${target.id}`)).toContain(product.id);
    expect((await db().query('SELECT customer_id FROM sebo.loyalty_points_history WHERE customer_id=$1', [target.id])).rows).toHaveLength(1);
  });
  it('never exposes inactive, hidden or unpublished products through saved favourites or IDs', async () => {
    const token = randomUUID();
    for (const [label, active, mode, published] of [
      ['public', true, 'visible', new Date()], ['hidden', true, 'hidden', new Date()],
      ['inactive', false, 'visible', new Date()], ['draft', true, 'visible', null],
    ] as const) {
      const row = (await db().query(`INSERT INTO sebo.produkte(name,slug,preis,aktiv,b2c_mode,veroeffentlicht_am)
        VALUES ($1,$2,100,$3,$4,$5) RETURNING id`, [label, randomUUID(), active, mode, published])).rows[0];
      // Simulate a product hidden AFTER the customer previously saved it.
      await db().query('INSERT INTO sebo.wunschliste(session_token,produkt_id) VALUES ($1,$2)', [token, row.id]);
    }
    expect((await wunschlisteProdukte(token)).map(p => p.name)).toEqual(['public']);
    expect(await wunschlisteIds(token)).toHaveLength(1);
  });
  it('cannot add a guessed private product to a wishlist', async () => {
    const row = (await db().query("INSERT INTO sebo.produkte(name,slug,preis,aktiv,b2c_mode) VALUES ('secret',$1,100,true,'hidden') RETURNING id", [randomUUID()])).rows[0];
    expect(await wunschlisteHinzufuegen(randomUUID(), row.id)).toBe(false);
  });
  it('keeps an already emailed confirmation usable during same-identity resends', async () => {
    const c = await create(801010);
    const first = await customerEmailHinzufuegen(c.id, 'pending-resend@audit.test');
    const again = await customerEmailHinzufuegen(c.id, 'pending-resend@audit.test');
    expect((again as { token: string }).token).toBe((first as { token: string }).token);
  });
  it('keeps an existing cabinet claim usable during same-identity resends', async () => {
    await db().query("INSERT INTO sebo.customers(email) VALUES ('claim-resend@audit.test')");
    const claim = await claimInitiieren('claim-resend@audit.test', 801009, null);
    const resend = await claimInitiieren('claim-resend@audit.test', 801009, null);
    expect((resend as { token: string }).token).toBe((claim as { token: string }).token);
  });
});
