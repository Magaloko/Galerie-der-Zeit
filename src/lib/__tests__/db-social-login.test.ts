import { beforeAll, afterAll, it, expect, describe, vi } from 'vitest';
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from './test-db';
import { __setPoolForTesting } from '@/lib/db';
import { piiEncrypt } from '@/lib/crypto/pii';
import { createTOTP } from '@/lib/totp';
import { TOTP, Secret } from 'otpauth';
import bcrypt from 'bcryptjs';
import * as social from '@/lib/auth/social-login';
import { passwortAendernAction } from '@/app/kunde/passwort/actions';

const m = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock('@/lib/auth/config', () => ({ auth: m.auth }));

describe.skipIf(!testDbAvailable())('browser social proof lifecycle (real PostgreSQL)', () => {
  beforeAll(async()=>{await setupTestSchema();__setPoolForTesting(getTestPool());});
  afterAll(async()=>{__setPoolForTesting(null);await teardownTestDb();});
  it('manages an existing Telegram customer password by ID with no email (real DB)', async () => {
    const pool = getTestPool()!;
    const customer = (await pool.query("INSERT INTO sebo.customers(email,passwort_hash,telegram_chat_id,telegram_verknuepft_am) VALUES (NULL,NULL,987650001,now()) RETURNING id")).rows[0];
    const proof = await social.issueSocialProof({ provider: 'telegram', subject: '987650001', email: null });
    const identity = await social.finishSocialLogin(proof, { accountType: 'customer' });
    expect(identity).toMatchObject({ id: customer.id, role: 'customer', email: null });
    m.auth.mockResolvedValue({ user: identity });
    const data = new FormData();
    data.set('altes_passwort', 'old-password');
    data.set('neues_passwort', 'new-password');
    data.set('neues_passwort_wdh', 'new-password');
    expect((await passwortAendernAction(null, data)).fehler).toMatch(/пароль.*не задан/i);
    expect((await pool.query('SELECT passwort_hash FROM sebo.customers WHERE id=$1', [customer.id])).rows[0].passwort_hash).toBeNull();
    await pool.query('UPDATE sebo.customers SET passwort_hash=$1 WHERE id=$2', [await bcrypt.hash('old-password', 4), customer.id]);
    expect(await passwortAendernAction(null, data)).toEqual({ ok: true });
    const updated = (await pool.query('SELECT email,passwort_hash FROM sebo.customers WHERE id=$1', [customer.id])).rows[0];
    expect(updated.email).toBeNull();
    expect(await bcrypt.compare('new-password', updated.passwort_hash)).toBe(true);
  });
  it('requires existing-account password to link Google, then reuses stable subject', async()=>{
    const password='local-test-password-123';
    const passwordHash=await bcrypt.hash(password,4);
    const c=(await getTestPool()!.query("INSERT INTO sebo.customers(email,passwort_hash) VALUES ('google@test.invalid',$1) RETURNING id",[passwordHash])).rows[0];
    const identity={provider:'google' as const,subject:'g-customer',email:'google@test.invalid'};
    const ticket=await social.issueSocialProof(identity);
    expect(await social.finishSocialLogin(ticket,{accountType:'customer'})).toBeNull();
    expect(await social.finishSocialLogin(ticket,{accountType:'customer',password:'wrong'})).toBeNull();
    expect(await social.finishSocialLogin(ticket,{accountType:'customer',password})).toMatchObject({id:c.id,role:'customer'});
    const next=await social.issueSocialProof({...identity,email:'changed@test.invalid'});
    expect(await social.finishSocialLogin(next,{accountType:'customer'})).toMatchObject({id:c.id,role:'customer'});
    const adminAttempt=await social.issueSocialProof(identity);
    expect(await social.finishSocialLogin(adminAttempt,{accountType:'admin'})).toBeNull();
  });
  it('links Google to existing admin with password plus enabled TOTP, never email alone', async()=>{
    process.env.PII_ENCRYPTION_KEY='social-login-test-key-not-for-production-123456';
    const password='admin-test-password-123';
    const {secret}=createTOTP('google-admin@test.invalid');
    const a=(await getTestPool()!.query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle,totp_aktiviert,totp_secret) VALUES ('google-admin@test.invalid',$1,'superadmin',true,$2) RETURNING id",[await bcrypt.hash(password,4),piiEncrypt(secret)])).rows[0];
    const identity={provider:'google' as const,subject:'g-admin',email:'google-admin@test.invalid'};
    const ticket=await social.issueSocialProof(identity);
    expect(await social.finishSocialLogin(ticket,{accountType:'admin',password})).toBeNull();
    const totpCode=new TOTP({secret:Secret.fromBase32(secret)}).generate();
    expect(await social.finishSocialLogin(ticket,{accountType:'admin',password,totpCode})).toMatchObject({id:a.id,role:'superadmin'});
    const next=await social.issueSocialProof(identity);
    expect(await social.finishSocialLogin(next,{accountType:'admin'})).toBeNull();
    expect(await social.finishSocialLogin(next,{accountType:'admin',totpCode})).toMatchObject({id:a.id,role:'superadmin'});
    delete process.env.PII_ENCRYPTION_KEY;
  });
  it('keeps customer and admin accounts with the same Google email distinct', async()=>{
    const password='same-email-local-test';
    const digest=await bcrypt.hash(password,4);
    const c=(await getTestPool()!.query("INSERT INTO sebo.customers(email,passwort_hash) VALUES ('dual@test.invalid',$1) RETURNING id",[digest])).rows[0];
    const a=(await getTestPool()!.query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle) VALUES ('dual@test.invalid',$1,'admin') RETURNING id",[digest])).rows[0];
    const identity={provider:'google' as const,subject:'dual-sub',email:'dual@test.invalid'};
    for (const [accountType,id] of [['customer',c.id],['admin',a.id]]) {
      const ticket=await social.issueSocialProof(identity);
      expect(await social.finishSocialLogin(ticket,{accountType})).toBeNull();
      expect(await social.finishSocialLogin(ticket,{accountType,password})).toMatchObject({id,role:accountType});
    }
  });
  it('limits unsuccessful proof redemption to five attempts and rejects expired proofs', async()=>{
    const ticket=await social.issueSocialProof({provider:'google',subject:'limited-google',email:'missing@test.invalid'});
    for(let i=0;i<6;i++) expect(await social.finishSocialLogin(ticket,{accountType:'customer'})).toBeNull();
    expect((await getTestPool()!.query("SELECT attempts FROM sebo.browser_login_proofs WHERE subject='limited-google'")).rows[0].attempts).toBe(5);
    const expired=await social.issueSocialProof({provider:'google',subject:'expired-google',email:'missing@test.invalid'});
    await getTestPool()!.query("UPDATE sebo.browser_login_proofs SET expires_at=now()-interval '1 minute' WHERE subject='expired-google'");
    expect(await social.finishSocialLogin(expired,{accountType:'customer'})).toBeNull();
    expect(await social.finishSocialLogin('f'.repeat(64),{accountType:'admin'})).toBeNull();
  });
  it('redeems a Google proof once under concurrency and rechecks active admin status', async()=>{
    const password='concurrency-google-test';
    const a=(await getTestPool()!.query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle) VALUES ('parallel-google@test.invalid',$1,'admin') RETURNING id",[await bcrypt.hash(password,4)])).rows[0];
    const identity={provider:'google' as const,subject:'parallel-google',email:'parallel-google@test.invalid'};
    const ticket=await social.issueSocialProof(identity);
    const results=await Promise.all([social.finishSocialLogin(ticket,{accountType:'admin',password}),social.finishSocialLogin(ticket,{accountType:'admin',password})]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const next=await social.issueSocialProof(identity);
    await getTestPool()!.query('UPDATE sebo.benutzer SET aktiv=false WHERE id=$1',[a.id]);
    expect(await social.finishSocialLogin(next,{accountType:'admin'})).toBeNull();
  });
});
