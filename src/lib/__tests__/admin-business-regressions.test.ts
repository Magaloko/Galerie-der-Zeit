import {beforeAll,afterAll,expect,it,describe,vi} from 'vitest';
const mail=vi.hoisted(()=>({send:vi.fn(async()=>{})}));
vi.mock('@/lib/email',()=>({sendEmail:mail.send,sendEmailStrict:mail.send}));
vi.mock('@/lib/module-base-server',()=>({getModuleBase:async()=>'/admin'}));
import {setupTestSchema,getTestPool,teardownTestDb,testDbAvailable} from './test-db';
import {__setPoolForTesting} from '@/lib/db';
import {loyaltyPunkteGutschreiben,loyaltyPunkteEinloesen,loyaltyPunkteManuellAnpassen} from '@/lib/db/loyalty';
import {orderStatusUpdate,orderCanceln,orderAlsBezahltMarkierenWennPending} from '@/lib/db/orders';
import {orderSetPaymentMethod} from '@/lib/db/order-payment';
import {subscribePrepare,subscribeConfirm,unsubscribeByToken,newsletterEmpfaengerSammeln,newsletterErstellen,newsletterAktualisieren,newsletterById} from '@/lib/db/newsletter';
vi.mock('@/lib/auth/config',()=>({auth:async()=>({user:{id:'customer',role:'admin'}})}));
vi.mock('@/lib/checkout/access',()=>({darfCheckoutBearbeiten:async()=>true}));
vi.mock('@/lib/notifications/customer-telegram',()=>({notifyOrderStatusChange:async()=>{},notifyOrderPaidStrict:async()=>{}}));
import {loyaltyImCheckoutAnwenden} from '@/app/(public)/checkout/loyalty-actions';
import {kategorieAktualisieren,kategorienStrukturSpeichern} from '@/lib/db/kategorien';
import {admin2faStartSetup,admin2faActivate,admin2faVerify} from '@/lib/db/admin-2fa';
import {generateTOTPCode} from '@/lib/totp';
import {postErstellen,postAktualisieren,postById} from '@/lib/db/journal';
import {newsletterVersendenAction} from '@/app/(admin)/admin/newsletter/actions';
import {issueSocialProof,finishSocialLogin} from '@/lib/auth/social-login';
import {orderPaidFinalisieren} from '@/lib/payment/paid-effects';
import {klickStatsFuerAffiliate,klickTimeline} from '@/lib/db/affiliate-tracking';
describe.skipIf(!testDbAvailable())('admin business regressions on real PostgreSQL',()=>{
 beforeAll(async()=>{await setupTestSchema();__setPoolForTesting(getTestPool());});
 afterAll(async()=>{__setPoolForTesting(null);await teardownTestDb();});
 async function fixture(points=100){
 const db=getTestPool()!;
 const c=await db.query("INSERT INTO sebo.customers(email,loyalty_points) VALUES($1,$2) RETURNING id",[crypto.randomUUID()+'@test.invalid',points]);
 const customerId=c.rows[0].id;
 const makeOrder=async()=>{const r=await db.query("INSERT INTO sebo.orders(customer_id,customer_email,status,subtotal_cents,total_cents,waehrung) VALUES($1,'test@example.invalid','pending',100000,100000,'KZT') RETURNING id",[customerId]);return r.rows[0].id as string;};
 return {db,customerId,orderId:await makeOrder(),makeOrder};
 }
 it('loads numeric zero affiliate click statistics instead of hiding a SQL failure',async()=>{
 expect(await klickStatsFuerAffiliate(crypto.randomUUID())).toEqual({gesamt:0,letzte_30:0,letzte_7:0,heute:0,bots:0});
 });
 it('loads a complete daily affiliate timeline when no clicks exist',async()=>{
 const rows=await klickTimeline(crypto.randomUUID(),7);expect(rows).toHaveLength(7);
 expect(rows.every(row=>row.klicks===0&&/^\d{4}-\d{2}-\d{2}$/.test(row.datum))).toBe(true);
 });
 it('credits usable points once even when purchase credit is retried concurrently',async()=>{
 const f=await fixture(20);const args={customerId:f.customerId,orderId:f.orderId,points:10};
 await Promise.all([loyaltyPunkteGutschreiben(args),loyaltyPunkteGutschreiben(args)]);
 expect((await f.db.query('SELECT loyalty_points FROM sebo.customers WHERE id=$1',[f.customerId])).rows[0].loyalty_points).toBe(30);
 });
 it('redeems positive points once under concurrent retry',async()=>{
 const f=await fixture(100);const args={customerId:f.customerId,orderId:f.orderId,points:50,rabattCents:5000};
 await Promise.all([loyaltyPunkteEinloesen(args),loyaltyPunkteEinloesen(args)]);
 expect((await f.db.query('SELECT loyalty_points FROM sebo.customers WHERE id=$1',[f.customerId])).rows[0].loyalty_points).toBe(50);
 });
 it('allows repeated manual additions and removals',async()=>{
 const f=await fixture(100);
 for(const pointsChange of [20,20,-10,-10])await loyaltyPunkteManuellAnpassen({customerId:f.customerId,pointsChange});
 expect((await f.db.query('SELECT loyalty_points FROM sebo.customers WHERE id=$1',[f.customerId])).rows[0].loyalty_points).toBe(120);
 });
 it('does not allow manual debits to consume points reserved by an open order',async()=>{
 const f=await fixture(100);const d=new FormData();d.set('order_id',f.orderId);d.set('points','100');expect(await loyaltyImCheckoutAnwenden(null,d)).toMatchObject({ok:true});
 await expect(loyaltyPunkteManuellAnpassen({customerId:f.customerId,pointsChange:-20})).rejects.toThrow(/unreservierte|verfügbare/);
 expect((await f.db.query('SELECT loyalty_points FROM sebo.customers WHERE id=$1',[f.customerId])).rows[0].loyalty_points).toBe(100);
 });
 it('permits crediting points to repair a legacy overallocated account',async()=>{
 const f=await fixture(100);await f.db.query('UPDATE sebo.orders SET pending_loyalty_points=200 WHERE id=$1',[f.orderId]);
 await loyaltyPunkteManuellAnpassen({customerId:f.customerId,pointsChange:20});
 expect((await f.db.query('SELECT loyalty_points FROM sebo.customers WHERE id=$1',[f.customerId])).rows[0].loyalty_points).toBe(120);
 });
 it('keeps payment status consistent when the admin marks an order paid',async()=>{
 const f=await fixture();await orderStatusUpdate(f.orderId,'paid',{bezahlt:true});
 expect((await f.db.query('SELECT status,payment_status FROM sebo.orders WHERE id=$1',[f.orderId])).rows[0]).toMatchObject({status:'paid',payment_status:'paid'});
 });
 it('records a late payment after fulfillment without regressing fulfillment and completes paid effects',async()=>{
 const f=await fixture();await f.db.query("UPDATE sebo.orders SET status='fulfilled',payment_method='stripe_card',payment_status='unpaid' WHERE id=$1",[f.orderId]);
 expect(await orderAlsBezahltMarkierenWennPending(f.orderId,'pi_late_test')).toBe('already-paid');
 expect((await f.db.query('SELECT status,payment_status FROM sebo.orders WHERE id=$1',[f.orderId])).rows[0]).toMatchObject({status:'fulfilled',payment_status:'paid'});
 await orderPaidFinalisieren(f.orderId);
 const effects=await f.db.query('SELECT status FROM sebo.order_paid_effects WHERE order_id=$1',[f.orderId]);
 expect(effects.rows).toHaveLength(5);expect(effects.rows.every(r=>r.status==='completed')).toBe(true);
 });
 it.each(['paid','fulfilled','completed'] as const)('settles remaining installments for %s when there is no successful refund',async status=>{
 const f=await fixture();await f.db.query('UPDATE sebo.orders SET status=$2,payment_status=\'partial\' WHERE id=$1',[f.orderId,status]);
 await f.db.query("INSERT INTO sebo.refund_records(order_id,amount_cents,status,idempotency_key) VALUES($1,100,'failed',$2)",[f.orderId,crypto.randomUUID()]);
 expect(await orderAlsBezahltMarkierenWennPending(f.orderId,'audit-installment')).toBe('already-paid');
 expect((await f.db.query('SELECT status,payment_status FROM sebo.orders WHERE id=$1',[f.orderId])).rows[0]).toMatchObject({status,payment_status:'paid'});
 });
 it.each(['paid','fulfilled','completed'] as const)('preserves successful partial refunds for %s on payment replay',async status=>{
 const f=await fixture();await f.db.query('UPDATE sebo.orders SET status=$2,payment_status=\'partial\' WHERE id=$1',[f.orderId,status]);
 await f.db.query("INSERT INTO sebo.refund_records(order_id,amount_cents,status,idempotency_key) VALUES($1,100,'succeeded',$2)",[f.orderId,crypto.randomUUID()]);
 expect(await orderAlsBezahltMarkierenWennPending(f.orderId,'audit-replay')).toBe('advanced');
 expect((await f.db.query('SELECT payment_status FROM sebo.orders WHERE id=$1',[f.orderId])).rows[0].payment_status).toBe('partial');
 });
 it('preserves a partial refund when the unchanged paid status is saved again',async()=>{
 const f=await fixture();await f.db.query("UPDATE sebo.orders SET status='paid',payment_status='partial',payment_meta='{}' WHERE id=$1",[f.orderId]);
 await orderStatusUpdate(f.orderId,'paid',{bezahlt:true});
 expect((await f.db.query('SELECT payment_status FROM sebo.orders WHERE id=$1',[f.orderId])).rows[0].payment_status).toBe('partial');
 });
 it.each(['bank_transfer','vor_ort'] as const)('allows the admin to cancel an unpaid manual %s reservation',async method=>{
 const f=await fixture();await orderSetPaymentMethod(f.orderId,{method,status:'unpaid',payment_reference:'manual-'+crypto.randomUUID()});
 await orderCanceln(f.orderId,'Admin cancel unpaid manual order');
 expect((await f.db.query('SELECT status FROM sebo.orders WHERE id=$1',[f.orderId])).rows[0].status).toBe('cancelled');
 });
 it('does not allocate the same points to concurrent pending orders',async()=>{
 const f=await fixture();const ids=[f.orderId,await f.makeOrder()];
 const results=await Promise.all(ids.map(async id=>{const d=new FormData();d.set('order_id',id);d.set('points','100');return loyaltyImCheckoutAnwenden(null,d);}));
 expect(results.filter(r=>r.ok)).toHaveLength(1);
 const reserved=await f.db.query('SELECT sum(pending_loyalty_points)::int AS total FROM sebo.orders WHERE customer_id=$1',[f.customerId]);
 expect(reserved.rows[0].total).toBe(100);
 });
 it('allows replacing and removing a pending loyalty discount',async()=>{
 const f=await fixture(200);const apply=async(points:number)=>{const d=new FormData();d.set('order_id',f.orderId);d.set('points',String(points));return loyaltyImCheckoutAnwenden(null,d);};
 expect(await apply(100)).toMatchObject({ok:true,points:100});expect(await apply(200)).toMatchObject({ok:true,points:200});expect(await apply(0)).toMatchObject({ok:true,totalCents:100000});
 });
 it('requires fresh confirmation to resubscribe an unsubscribed address',async()=>{
 const email=crypto.randomUUID()+'@test.invalid';const initial=await subscribePrepare({email});const s=await subscribeConfirm(initial.token);expect(s).not.toBeNull();
 await unsubscribeByToken(s!.unsubscribe_token);const retry=await subscribePrepare({email});
 expect((await newsletterEmpfaengerSammeln()).some(r=>r.email===email)).toBe(false);
 await subscribeConfirm(retry.token);expect((await newsletterEmpfaengerSammeln()).some(r=>r.email===email)).toBe(true);
 });
 it('reactivates customer newsletter consent only after explicit confirmation while preserving DNC',async()=>{
 const email=crypto.randomUUID()+'@test.invalid';await getTestPool()!.query('INSERT INTO sebo.customers(email,newsletter_aktiv) VALUES($1,false)',[email]);
 let s=await subscribePrepare({email});await subscribeConfirm(s.token);
 expect((await newsletterEmpfaengerSammeln()).some(r=>r.email===email)).toBe(true);
 const subscriber=(await getTestPool()!.query('SELECT unsubscribe_token FROM sebo.newsletter_subscribers WHERE email=$1',[email])).rows[0];
 await unsubscribeByToken(subscriber.unsubscribe_token);s=await subscribePrepare({email});
 expect((await newsletterEmpfaengerSammeln()).some(r=>r.email===email)).toBe(false);
 await subscribeConfirm(s.token);expect((await newsletterEmpfaengerSammeln()).some(r=>r.email===email)).toBe(true);
 await getTestPool()!.query('UPDATE sebo.customers SET dnc_aktiv=true WHERE email=$1',[email]);
 s=await subscribePrepare({email});await subscribeConfirm(s.token);
 expect((await newsletterEmpfaengerSammeln()).some(r=>r.email===email)).toBe(false);
 });
 it('ignores unexpected newsletter update keys rather than executing their SQL',async()=>{
 const n=await newsletterErstellen({titel:'Audit',betreff:'Original'});
 const malicious={betreff:'Safe',"titel = 'Injected', preheader":'Overwritten'};
 await newsletterAktualisieren(n.id,malicious);
 expect(await newsletterById(n.id)).toMatchObject({titel:'Audit',betreff:'Safe'});
 });
 it('honors customer DNC for the default newsletter audience',async()=>{
 const email=crypto.randomUUID()+'@test.invalid';await getTestPool()!.query('INSERT INTO sebo.customers(email,dnc_aktiv,newsletter_aktiv) VALUES($1,true,false)',[email]);
 const s=await subscribePrepare({email});await subscribeConfirm(s.token);
 expect((await newsletterEmpfaengerSammeln()).some(r=>r.email===email)).toBe(false);
 });
 it('unsubscribes segment customers with no subscriber row using their existing token',async()=>{
 const email=crypto.randomUUID()+'@test.invalid';const c=(await getTestPool()!.query('INSERT INTO sebo.customers(email,newsletter_aktiv,email_bestaetigt_am) VALUES($1,true,now()) RETURNING id,dnc_token',[email])).rows[0];
 expect(await unsubscribeByToken(c.dnc_token)).toBe(true);
 expect((await getTestPool()!.query('SELECT newsletter_aktiv FROM sebo.customers WHERE id=$1',[c.id])).rows[0].newsletter_aktiv).toBe(false);
 });
 it('rejects cyclic category parents through single and batch updates',async()=>{
 const db=getTestPool()!;const a=(await db.query("INSERT INTO sebo.kategorien(name,slug) VALUES('Cycle A',$1) RETURNING id",[crypto.randomUUID()])).rows[0].id;
 const b=(await db.query("INSERT INTO sebo.kategorien(name,slug,eltern_id) VALUES('Cycle B',$1,$2) RETURNING id",[crypto.randomUUID(),a])).rows[0].id;
 await expect(kategorieAktualisieren(a,{eltern_id:b})).rejects.toThrow(/[Zz]ykl|cycle/i);
 await expect(kategorienStrukturSpeichern([{id:a,eltern_id:b,aktiv:true,sortierung:0},{id:b,eltern_id:a,aktiv:true,sortierung:1}])).rejects.toThrow(/[Zz]ykl|cycle/i);
 });
 it('consumes each 2FA backup code only once under parallel login attempts',async()=>{
 const db=getTestPool()!;const admin=(await db.query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle) VALUES($1,'unused','admin') RETURNING id",[crypto.randomUUID()+'@test.invalid'])).rows[0];
 const setup=await admin2faStartSetup(admin.id,'backup@test.invalid');const activated=await admin2faActivate(admin.id,generateTOTPCode(setup.secret));expect(activated).not.toBeNull();
 const results=await Promise.all([admin2faVerify(admin.id,activated!.backupCodes[0]),admin2faVerify(admin.id,activated!.backupCodes[0])]);
 expect(results.filter(Boolean)).toHaveLength(1);
 });
 it.each(['google','telegram'] as const)('accepts a backup code with an existing %s admin binding',async provider=>{
 const db=getTestPool()!;const email=crypto.randomUUID()+'@test.invalid';const subject=provider==='telegram'?'990000099':crypto.randomUUID();
 const admin=(await db.query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle,telegram_chat_id,telegram_verknuepft_am) VALUES($1,'unused','admin',$2,now()) RETURNING id",[email,provider==='telegram'?subject:null])).rows[0];
 if(provider==='google')await db.query("INSERT INTO sebo.google_browser_identities(subject,account_type,admin_id) VALUES($1,'admin',$2)",[subject,admin.id]);
 const setup=await admin2faStartSetup(admin.id,email);const activated=await admin2faActivate(admin.id,generateTOTPCode(setup.secret));
 const proof=await issueSocialProof({provider,subject,email});
 expect(await finishSocialLogin(proof,{accountType:'admin',totpCode:activated!.backupCodes[0]})).toMatchObject({id:admin.id,role:'admin'});
 });
 it('ignores injected SQL identifiers in journal updates',async()=>{
 const p=await postErstellen({titel:'Original title'});
 const data={excerpt:'Safe',"titel = 'Injected', seo_titel":'bad'};await postAktualisieren(p.id,data);
 expect(await postById(p.id)).toMatchObject({titel:'Original title',excerpt:'Safe'});
 });
 it('accepts valid category parent reversal in one batch',async()=>{
 const db=getTestPool()!;const a=(await db.query("INSERT INTO sebo.kategorien(name,slug) VALUES('Swap A',$1) RETURNING id",[crypto.randomUUID()])).rows[0].id;
 const b=(await db.query("INSERT INTO sebo.kategorien(name,slug,eltern_id) VALUES('Swap B',$1,$2) RETURNING id",[crypto.randomUUID(),a])).rows[0].id;
 await kategorienStrukturSpeichern([{id:b,eltern_id:null,aktiv:true,sortierung:0},{id:a,eltern_id:b,aktiv:true,sortierung:1}]);
 expect((await db.query('SELECT eltern_id FROM sebo.kategorien WHERE id=$1',[a])).rows[0].eltern_id).toBe(b);
 });
 async function mailing(){
 await getTestPool()!.query('UPDATE sebo.newsletter_subscribers SET unsubscribed_am=now()');
 const email=crypto.randomUUID()+'@test.invalid';const subscription=await subscribePrepare({email});await subscribeConfirm(subscription.token);
 return newsletterErstellen({titel:'Mail test',betreff:'Mail test'});
 }
 it('does not mark failed newsletter delivery as sent and permits an explicit retry',async()=>{
 const n=await mailing();mail.send.mockClear();mail.send.mockRejectedValueOnce(new Error('Provider rejected delivery'));
 expect(await newsletterVersendenAction(n.id)).toHaveProperty('fehler');
 expect((await newsletterById(n.id))!.status).not.toBe('versendet');
 expect(await newsletterVersendenAction(n.id)).toMatchObject({ok:true,anzahl:1});
 });
 it('does not send twice when operators start the same newsletter concurrently',async()=>{
 const n=await mailing();let release:()=>void=()=>{};const gate=new Promise<void>(resolve=>{release=resolve;});
 let deliveries=0;mail.send.mockImplementation(async()=>{deliveries++;await gate;});
 const a=newsletterVersendenAction(n.id);const b=newsletterVersendenAction(n.id);
 await new Promise(resolve=>setTimeout(resolve,50));release();await Promise.all([a,b]);
 expect(deliveries).toBe(1);mail.send.mockImplementation(async()=>{});
 });
});
