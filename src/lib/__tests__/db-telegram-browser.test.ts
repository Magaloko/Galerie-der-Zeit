import {beforeAll,afterAll,it,expect,describe} from 'vitest';
import {getTestPool,setupTestSchema,teardownTestDb,testDbAvailable} from './test-db';
import {__setPoolForTesting} from '@/lib/db';
import {issueSocialProof,finishSocialLogin} from '@/lib/auth/social-login';
import {piiEncrypt} from '@/lib/crypto/pii';
import {createTOTP} from '@/lib/totp';
import {TOTP,Secret} from 'otpauth';

describe.skipIf(!testDbAvailable())('Telegram browser existing binding',()=>{
 beforeAll(async()=>{await setupTestSchema();__setPoolForTesting(getTestPool());},30000);
 afterAll(async()=>{__setPoolForTesting(null);await teardownTestDb();});
 const identity=(id:number)=>({provider:'telegram' as const,subject:String(id),email:null});
 it('uses existing confirmed customer binding without password or email; single use',async()=>{
  const c=(await getTestPool()!.query("INSERT INTO sebo.customers(telegram_chat_id,telegram_verknuepft_am) VALUES (771,now()) RETURNING id")).rows[0];
  const ticket=await issueSocialProof(identity(771));
  expect(await finishSocialLogin(ticket,{accountType:'admin'})).toBeNull();
  expect(await finishSocialLogin(ticket,{accountType:'customer'})).toMatchObject({id:c.id,role:'customer'});
  expect(await finishSocialLogin(ticket,{accountType:'customer'})).toBeNull();
  expect((await getTestPool()!.query('SELECT count(*) FROM sebo.google_browser_identities')).rows[0].count).toBe(0);
 });
 it('rejects unknown, unconfirmed and removed bindings without account creation',async()=>{
  const before=(await getTestPool()!.query('SELECT count(*) FROM sebo.customers')).rows[0].count;
  expect(await finishSocialLogin(await issueSocialProof(identity(772)),{accountType:'customer'})).toBeNull();
  await getTestPool()!.query('INSERT INTO sebo.customers(telegram_chat_id) VALUES (773)');
  const ticket=await issueSocialProof(identity(773));
  expect(await finishSocialLogin(ticket,{accountType:'customer'})).toBeNull();
  await getTestPool()!.query('UPDATE sebo.customers SET telegram_verknuepft_am=now() WHERE telegram_chat_id=773');
  const revoked=await issueSocialProof(identity(773));
  await getTestPool()!.query('UPDATE sebo.customers SET telegram_chat_id=NULL WHERE telegram_chat_id=773');
  expect(await finishSocialLogin(revoked,{accountType:'customer'})).toBeNull();
  expect(Number((await getTestPool()!.query('SELECT count(*) FROM sebo.customers')).rows[0].count)).toBe(Number(before)+1);
 });
 it('preserves admin role and TOTP and rejects inactive admins',async()=>{
  process.env.PII_ENCRYPTION_KEY='telegram-test-only-key-12345678901234567890';
  const {secret}=createTOTP('telegram@test.invalid');
  const a=(await getTestPool()!.query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle,telegram_chat_id,telegram_verknuepft_am,totp_aktiviert,totp_secret) VALUES ('telegram@test.invalid','unused','superadmin',774,now(),true,$1) RETURNING id",[piiEncrypt(secret)])).rows[0];
  const ticket=await issueSocialProof(identity(774));
  expect(await finishSocialLogin(ticket,{accountType:'admin'})).toBeNull();
  const totpCode=new TOTP({secret:Secret.fromBase32(secret)}).generate();
  expect(await finishSocialLogin(ticket,{accountType:'admin',totpCode})).toMatchObject({id:a.id,role:'superadmin'});
  const inactive=await issueSocialProof(identity(774));
  await getTestPool()!.query('UPDATE sebo.benutzer SET aktiv=false WHERE id=$1',[a.id]);
  expect(await finishSocialLogin(inactive,{accountType:'admin',totpCode})).toBeNull();
  delete process.env.PII_ENCRYPTION_KEY;
 });
});
