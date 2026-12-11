import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { __setPoolForTesting, withTransaction } from '@/lib/db';
import { leadAusKanalErstellen, leadsListe } from '@/lib/db/leads';
import { updateTelegramLead, deleteTelegramConversation, mutateTelegramConversations } from '@/lib/db/telegram-inbox';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';
describe.skipIf(!testDbAvailable())('Telegram inbox ownership and internal next steps', () => {
  let admin: string; let other: string;
  const db = () => getTestPool()!;
  beforeAll(async () => {
    await setupTestSchema(); __setPoolForTesting(db());
    const ids = await db().query("INSERT INTO sebo.benutzer(email, passwort_hash, rolle) VALUES ($1,'test','admin'),($2,'test','admin') RETURNING id", [randomUUID()+'@test.invalid', randomUUID()+'@test.invalid']);
    [admin, other] = ids.rows.map(row => row.id);
  }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  async function lead(owner: string | null = null) {
    return (await db().query("INSERT INTO sebo.leads(quelle, zugewiesen_an) VALUES ('telegram', $1) RETURNING id", [owner])).rows[0].id;
  }
  it('rolls back a failed inbound insert and deduplicates concurrent deliveries', async () => {
    const externalId = `tg:test:${randomUUID()}`;
    const input = { quelle: 'telegram' as const, externe_id: externalId, text: 'Есть ли доставка?' };
    const receive = () => withTransaction(client => leadAusKanalErstellen(input, client));
    await db().query(`
      CREATE FUNCTION sebo.test_reject_inbound_message() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Inbound message failed'; END $$;
      CREATE TRIGGER test_reject_inbound_message BEFORE INSERT ON sebo.lead_messages
      FOR EACH ROW EXECUTE FUNCTION sebo.test_reject_inbound_message()
    `);
    try {
      await expect(receive()).rejects.toThrow('Inbound message failed');
      expect((await db().query('SELECT id FROM sebo.leads WHERE externe_id=$1', [externalId])).rowCount).toBe(0);
    } finally {
      await db().query('DROP TRIGGER test_reject_inbound_message ON sebo.lead_messages; DROP FUNCTION sebo.test_reject_inbound_message()');
    }

    const results = await Promise.all([receive(), receive()]);
    expect(results.map(result => result.created).sort()).toEqual([false, true]);
    expect(results[0].id).toBe(results[1].id);
    expect((await db().query('SELECT text FROM sebo.lead_messages WHERE lead_id=$1', [results[0].id])).rows)
      .toEqual([{ text: input.text }]);
  });
  it('archives and restores only selected conversations without deleting their messages', async () => {
    const first = await lead(), second = await lead(), untouched = await lead();
    await db().query("INSERT INTO sebo.lead_messages(lead_id,richtung,text) VALUES ($1,'inbound','Keep')", [first]);
    expect(await mutateTelegramConversations(admin, [first, second], 'archive')).toBe(2);
    expect(await mutateTelegramConversations(admin, [first, second], 'archive')).toBe(0);
    expect((await db().query('SELECT status FROM sebo.leads WHERE id=$1', [untouched])).rows[0].status).toBe('neu');
    expect((await db().query('SELECT status FROM sebo.leads WHERE id=ANY($1::uuid[])', [[first,second]])).rows.map(row=>row.status)).toEqual(['archiviert','archiviert']);
    expect(await mutateTelegramConversations(admin, [first, second, untouched], 'restore')).toBe(2);
    expect((await db().query('SELECT text FROM sebo.lead_messages WHERE lead_id=$1', [first])).rows[0].text).toBe('Keep');
    expect((await db().query("SELECT count(*)::int AS n FROM sebo.audit_log WHERE action='lead.restored' AND resource_id=ANY($1::text[])", [[first,second]])).rows[0].n).toBe(2);
  });
  it('rolls back the entire batch if any audit record fails', async () => {
    const first = await lead(), second = await lead();
    await db().query(`CREATE FUNCTION sebo.test_reject_bulk_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Batch audit failure'; END $$;
      CREATE TRIGGER test_reject_bulk_audit BEFORE INSERT ON sebo.audit_log
      FOR EACH ROW WHEN (NEW.action = 'lead.deleted') EXECUTE FUNCTION sebo.test_reject_bulk_audit()`);
    try { await expect(mutateTelegramConversations(admin, [first,second], 'delete')).rejects.toThrow('Batch audit failure'); }
    finally { await db().query('DROP TRIGGER test_reject_bulk_audit ON sebo.audit_log; DROP FUNCTION sebo.test_reject_bulk_audit()'); }
    expect((await db().query('SELECT id FROM sebo.leads WHERE id=ANY($1::uuid[])', [[first,second]])).rowCount).toBe(2);
    expect(await mutateTelegramConversations(admin, [first,second], 'delete')).toBe(2);
    expect(await mutateTelegramConversations(admin, [first,second], 'delete')).toBe(0);
  });
  it('claims the inquiry and records only an internal next-step note', async () => {
    const id = await lead();
    await updateTelegramLead(admin, { id, status: 'in_arbeit', note: 'Уточнить доставку', claim: true });
    expect((await db().query('SELECT status, zugewiesen_an FROM sebo.leads WHERE id=$1', [id])).rows[0]).toMatchObject({ status: 'in_arbeit', zugewiesen_an: admin });
    expect((await db().query('SELECT richtung,text,autor_id FROM sebo.lead_messages WHERE lead_id=$1', [id])).rows).toEqual([{ richtung: 'interne_notiz', text: 'Следующий шаг: Уточнить доставку', autor_id: admin }]);
  });
  it('deletes messages and private photos, preserving the customer, product, inquiry and draft order', async () => {
    const email = `${randomUUID()}@test.invalid`;
    const customer = (await db().query('INSERT INTO sebo.customers(email) VALUES ($1) RETURNING id', [email])).rows[0].id;
    const product = (await db().query('INSERT INTO sebo.produkte(name,slug,preis) VALUES ($1,$1,100) RETURNING id', [randomUUID()])).rows[0].id;
    const contact = (await db().query("INSERT INTO sebo.kontaktanfragen(name,email,nachricht,produkt_id) VALUES ('Audit Test',$1,'Local test',$2) RETURNING id", [email, product])).rows[0].id;
    const id = (await db().query('SELECT id FROM sebo.leads WHERE kontaktanfrage_id=$1', [contact])).rows[0].id;
    await db().query('UPDATE sebo.leads SET customer_id=$1 WHERE id=$2', [customer, id]);
    await db().query("INSERT INTO sebo.lead_messages(lead_id,richtung,text) VALUES ($1,'inbound','Test'),($1,'interne_notiz','Note')", [id]);
    await db().query('INSERT INTO sebo.lead_photos(lead_id,image_data) VALUES ($1,$2)', [id, Buffer.from('test-photo')]);
    const order = (await db().query("INSERT INTO sebo.orders(customer_id,customer_email,total_cents,status) VALUES ($1,$2,10000,'paid') RETURNING id", [customer, email])).rows[0].id;
    const draft = (await db().query('INSERT INTO sebo.draft_orders(lead_id,customer_id,customer_email,total_cents) VALUES ($1,$2,$3,10000) RETURNING id', [id, customer, email])).rows[0].id;
    await deleteTelegramConversation(admin, id);
    expect((await db().query('SELECT id FROM sebo.leads WHERE id=$1', [id])).rowCount).toBe(0);
    expect((await db().query('SELECT id FROM sebo.lead_messages WHERE lead_id=$1', [id])).rowCount).toBe(0);
    expect((await db().query('SELECT id FROM sebo.lead_photos WHERE lead_id=$1', [id])).rowCount).toBe(0);
    expect((await db().query('SELECT id FROM sebo.customers WHERE id=$1', [customer])).rowCount).toBe(1);
    expect((await db().query('SELECT id FROM sebo.produkte WHERE id=$1', [product])).rowCount).toBe(1);
    expect((await db().query('SELECT id FROM sebo.kontaktanfragen WHERE id=$1', [contact])).rowCount).toBe(1);
    expect((await db().query('SELECT status,total_cents FROM sebo.orders WHERE id=$1', [order])).rows[0]).toMatchObject({ status:'paid', total_cents:10000 });
    expect((await db().query('SELECT lead_id,total_cents,customer_id FROM sebo.draft_orders WHERE id=$1', [draft])).rows[0]).toMatchObject({ lead_id:null, total_cents:10000, customer_id:customer });
    await deleteTelegramConversation(admin, id);
    const audit = await db().query("SELECT actor_id,metadata FROM sebo.audit_log WHERE action='lead.deleted' AND resource_id=$1", [id]);
    expect(audit.rows).toEqual([{ actor_id:admin, metadata:{ scope:'inbox_conversation' } }]);
  });
  it('refuses a removed or deactivated administrator without deleting anything', async () => {
    const id = await lead();
    await expect(deleteTelegramConversation(randomUUID(), id)).rejects.toThrow('Admin access revoked');
    await db().query('UPDATE sebo.benutzer SET aktiv=false WHERE id=$1', [other]);
    try { await expect(deleteTelegramConversation(other, id)).rejects.toThrow('Admin access revoked'); }
    finally { await db().query('UPDATE sebo.benutzer SET aktiv=true WHERE id=$1', [other]); }
    expect((await db().query('SELECT id FROM sebo.leads WHERE id=$1', [id])).rowCount).toBe(1);
  });
  it('rolls back deletion and its message cascade if the audit cannot be written', async () => {
    const id = await lead();
    await db().query("INSERT INTO sebo.lead_messages(lead_id,richtung,text) VALUES ($1,'inbound','Keep on failure')", [id]);
    await db().query(`CREATE FUNCTION sebo.test_reject_lead_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Test audit failure'; END $$;
      CREATE TRIGGER test_reject_lead_audit BEFORE INSERT ON sebo.audit_log
      FOR EACH ROW WHEN (NEW.action = 'lead.deleted') EXECUTE FUNCTION sebo.test_reject_lead_audit()`);
    try { await expect(deleteTelegramConversation(admin, id)).rejects.toThrow('Test audit failure'); }
    finally { await db().query('DROP TRIGGER test_reject_lead_audit ON sebo.audit_log; DROP FUNCTION sebo.test_reject_lead_audit()'); }
    expect((await db().query('SELECT id FROM sebo.leads WHERE id=$1', [id])).rowCount).toBe(1);
    expect((await db().query('SELECT text FROM sebo.lead_messages WHERE lead_id=$1', [id])).rows).toEqual([{ text:'Keep on failure' }]);
  });
  it('does not steal ownership, update status or insert a note when claim fails', async () => {
    const id = await lead(other);
    await expect(updateTelegramLead(admin, { id, status: 'beantwortet', note: 'Failed claim', claim: true })).rejects.toThrow('Lead missing or already assigned');
    expect((await db().query('SELECT status, zugewiesen_an FROM sebo.leads WHERE id=$1', [id])).rows[0]).toMatchObject({ status: 'neu', zugewiesen_an: other });
    expect((await db().query('SELECT id FROM sebo.lead_messages WHERE lead_id=$1', [id])).rows).toHaveLength(0);
  });
  it('reapplies the note-width migration without losing notes or its direction constraint', async () => {
    const migration = readFileSync('sql/117_lead_internal_note_direction.sql', 'utf8');
    await db().query(migration);
    await db().query(migration);
    const id = await lead();
    await updateTelegramLead(admin, { id, status: 'in_arbeit', note: 'Повторная проверка', claim: false });
    expect((await db().query('SELECT richtung FROM sebo.lead_messages WHERE lead_id=$1', [id])).rows[0].richtung).toBe('interne_notiz');
    await expect(db().query("INSERT INTO sebo.lead_messages(lead_id,richtung,text) VALUES ($1,'invalid','bad')", [id])).rejects.toThrow();
  });
  it('filters unassigned, owned and channel-specific conversations before counting and paging', async () => {
    const name = randomUUID();
    await db().query("INSERT INTO sebo.leads(quelle,kontakt_name,zugewiesen_an,status) VALUES ('telegram',$1,NULL,'neu'),('telegram',$1,$2,'in_arbeit'),('mail',$1,NULL,'archiviert')", [name,admin]);
    const unassigned = await leadsListe({ suche:name, status:'offen', unzugewiesen:true, sortierung:'aktualisiert' });
    expect(unassigned.gesamt).toBe(1);
    expect(unassigned.items[0].zugewiesen_an).toBeNull();
    const mine = await leadsListe({ suche:name, status:'offen', meine_user_id:admin });
    expect(mine.gesamt).toBe(1);
    expect(mine.items[0].zugewiesen_an).toBe(admin);
    expect((await leadsListe({ suche:name, status:'archiviert', quelle:'mail' })).gesamt).toBe(1);
  });
  it('sorts by recent activity and searches records beyond the first page', async () => {
    const name = randomUUID();
    await db().query("INSERT INTO sebo.leads(quelle,kontakt_name,status,aktualisiert_am) SELECT 'telegram',$1,'neu','2026-01-01'::timestamptz + n * interval '1 day' FROM generate_series(1,23) n", [name]);
    const first = await leadsListe({ suche:name, status:'offen', limit:20, sortierung:'aktualisiert' });
    const second = await leadsListe({ suche:name, status:'offen', limit:20, seite:2, sortierung:'aktualisiert' });
    expect(first.gesamt).toBe(23); expect(first.seiten).toBe(2);
    expect(first.items).toHaveLength(20); expect(second.items).toHaveLength(3);
    expect(new Set([...first.items,...second.items].map(item=>item.id)).size).toBe(23);
    expect(new Date(first.items[0].aktualisiert_am).getTime()).toBeGreaterThan(new Date(second.items[0].aktualisiert_am).getTime());
  });

  it('finds linked product names and older conversation messages, including answered leads in All', async () => {
    const name = randomUUID();
    const product = (await db().query("INSERT INTO sebo.produkte(name,slug,preis) VALUES ($1,$1,250) RETURNING id", [name])).rows[0].id;
    const id = (await db().query("INSERT INTO sebo.leads(quelle,status,produkt_id) VALUES ('telegram','beantwortet',$1) RETURNING id", [product])).rows[0].id;
    expect((await leadsListe({ suche:name, status:'alle' })).items.map(l=>l.id)).toContain(id);
    expect((await leadsListe({ suche:name, status:'offen' })).gesamt).toBe(0);
    const olderMessage = randomUUID();
    await db().query("INSERT INTO sebo.lead_messages(lead_id,richtung,text) VALUES ($1,'inbound',$2)", [id,olderMessage]);
    const result = await leadsListe({ suche:olderMessage, status:'alle' });
    expect(result.gesamt).toBe(1); expect(result.items[0].id).toBe(id);
  });

});
