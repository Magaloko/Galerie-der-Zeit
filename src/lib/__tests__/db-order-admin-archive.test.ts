import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { ordersListe, orderCanceln } from '@/lib/db/orders';
import { setOrderAdminArchived } from '@/lib/db/order-admin-archive';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';

describe.skipIf(!testDbAvailable())('Order administration archive',()=>{
  let admin:string;
  const db=()=>getTestPool()!;
  beforeAll(async()=>{
    await setupTestSchema();__setPoolForTesting(db());
    admin=(await db().query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle) VALUES ($1,'test','admin') RETURNING id",[randomUUID()+'@test.invalid'])).rows[0].id;
  },60000);
  afterAll(async()=>{__setPoolForTesting(null);await teardownTestDb();});
  async function order(status='cancelled') {return (await db().query("INSERT INTO sebo.orders(customer_email,status,subtotal_cents,total_cents,waehrung) VALUES ('test@example.invalid',$1,10000,10000,'KZT') RETURNING id",[status])).rows[0].id;}
  it('archives/restores reversibly while preserving amount/status and customer history',async()=>{
    const id=await order();
    await setOrderAdminArchived(admin,id,true);
    expect((await ordersListe({admin_archived:false})).items.map(row=>row.id)).not.toContain(id);
    expect((await ordersListe({admin_archived:true})).items.map(row=>row.id)).toContain(id);
    expect((await ordersListe({})).items.find(row=>row.id===id)).toMatchObject({status:'cancelled',total_cents:10000});
    await setOrderAdminArchived(admin,id,false);
    expect((await ordersListe({admin_archived:false})).items.map(row=>row.id)).toContain(id);
  });
  it.each(['pending','paid','fulfilled'])('archives %s orders without changing their business data',async status=>{
    const id=await order(status);
    if(status==='paid') await db().query("UPDATE sebo.orders SET payment_status='paid', bezahlt_am=now() WHERE id=$1",[id]);
    // The existing update trigger touches the modification timestamp on any edit.
    const snapshot=async()=> (await db().query("SELECT to_jsonb(o)-'admin_archived_at'-'admin_archived_by'-'aktualisiert_am' AS data FROM sebo.orders o WHERE id=$1",[id])).rows[0].data;
    const before=await snapshot();
    await setOrderAdminArchived(admin,id,true);
    expect(await snapshot()).toEqual(before);
    expect((await ordersListe({admin_archived:false})).items.map(row=>row.id)).not.toContain(id);
    expect((await ordersListe({admin_archived:true})).items.map(row=>row.id)).toContain(id);
    await setOrderAdminArchived(admin,id,false);
    expect(await snapshot()).toEqual(before);
    expect((await ordersListe({admin_archived:false})).items.map(row=>row.id)).toContain(id);
  });
  it('does not cancel a partially paid legacy order even when its payment method is missing',async()=>{
    const id=await order('pending');
    await db().query("UPDATE sebo.orders SET payment_status='partial',payment_method=NULL WHERE id=$1",[id]);
    await expect(orderCanceln(id,'Test')).rejects.toThrow('Refund-Workflow');
    expect((await db().query('SELECT status FROM sebo.orders WHERE id=$1',[id])).rows[0].status).toBe('pending');
  });
  it('is idempotent under concurrent retries and audits exactly once',async()=>{
    const id=await order();
    await Promise.all([setOrderAdminArchived(admin,id,true),setOrderAdminArchived(admin,id,true)]);
    expect((await db().query("SELECT count(*)::int AS n FROM sebo.audit_log WHERE action='order.admin.archive' AND resource_id=$1",[id])).rows[0].n).toBe(1);
  });
  it('checks the actor again inside the transaction',async()=>{
    const id=await order();
    await db().query('UPDATE sebo.benutzer SET aktiv=false WHERE id=$1',[admin]);
    try{await expect(setOrderAdminArchived(admin,id,true)).rejects.toThrow('archive-forbidden');}
    finally{await db().query('UPDATE sebo.benutzer SET aktiv=true WHERE id=$1',[admin]);}
    expect((await db().query('SELECT admin_archived_at FROM sebo.orders WHERE id=$1',[id])).rows[0].admin_archived_at).toBeNull();
  });
  it('rolls archive state back if mandatory audit storage fails',async()=>{
    const id=await order();
    await db().query("CREATE FUNCTION sebo.archive_test_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='order.admin.archive' THEN RAISE EXCEPTION 'audit failed'; END IF; RETURN NEW; END $$; CREATE TRIGGER archive_test_fail BEFORE INSERT ON sebo.audit_log FOR EACH ROW EXECUTE FUNCTION sebo.archive_test_fail()");
    try{await expect(setOrderAdminArchived(admin,id,true)).rejects.toThrow('audit failed');}
    finally{await db().query('DROP TRIGGER archive_test_fail ON sebo.audit_log; DROP FUNCTION sebo.archive_test_fail()');}
    expect((await db().query('SELECT admin_archived_at FROM sebo.orders WHERE id=$1',[id])).rows[0].admin_archived_at).toBeNull();
  });
});
