import { beforeAll, afterAll, it, expect, describe, vi } from 'vitest';
const delivery=vi.hoisted(()=>({send:vi.fn().mockResolvedValue(undefined)}));
vi.mock('@/lib/email',()=>({sendEmailStrict:delivery.send}));
vi.mock('next/headers',()=>({headers:async()=>new Headers({'x-real-ip':'192.0.2.15'})}));
import { adminPasswortVergessenAction } from '@/app/(auth)/passwort-vergessen/actions';
import { passwortSetzenAction } from '@/app/(auth)/passwort-setzen/actions';
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from './test-db';
import { __setPoolForTesting } from '@/lib/db';
import { benutzerSetupTokenSetzen, benutzerSetupEinloesen } from '@/lib/db/benutzer';
import bcrypt from 'bcryptjs';

describe.skipIf(!testDbAvailable())('admin recovery PostgreSQL lifecycle', () => {
  beforeAll(async()=>{ await setupTestSchema(); __setPoolForTesting(getTestPool()); });
  afterAll(async()=>{ __setPoolForTesting(null); await teardownTestDb(); });
  it('stores only a digest, resets the exact admin once and preserves customer, role and TOTP', async()=>{
    const db=getTestPool()!;
    await db.query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle,totp_aktiviert,totp_secret) VALUES ('recovery@test.invalid','old','superadmin',true,'unchanged-secret')");
    await db.query("INSERT INTO sebo.customers(email,passwort_hash) VALUES ('recovery@test.invalid','customer-unchanged')");
    const token=await benutzerSetupTokenSetzen('recovery@test.invalid',1);
    const stored=(await db.query("SELECT password_reset_token FROM sebo.benutzer WHERE email='recovery@test.invalid'")).rows[0];
    expect(stored.password_reset_token).not.toBe(token);
    expect(await benutzerSetupEinloesen(token!,'local-new-password-123')).toBe(true);
    expect(await benutzerSetupEinloesen(token!,'replayed-password-123')).toBe(false);
    const admin=(await db.query("SELECT * FROM sebo.benutzer WHERE email='recovery@test.invalid'")).rows[0];
    expect(await bcrypt.compare('local-new-password-123',admin.passwort_hash)).toBe(true);
    expect(admin).toMatchObject({rolle:'superadmin',totp_aktiviert:true,totp_secret:'unchanged-secret',password_reset_token:null});
    expect((await db.query("SELECT passwort_hash FROM sebo.customers WHERE email='recovery@test.invalid'")).rows[0].passwort_hash).toBe('customer-unchanged');
  });
  it('completes public request → captured email → existing redemption action with real DB and bcrypt',async()=>{
    const request=new FormData();request.set('email','recovery@test.invalid');
    expect(await adminPasswortVergessenAction(null,request)).toEqual({ok:true});
    expect(delivery.send).toHaveBeenCalledTimes(1);
    const html=delivery.send.mock.calls[0][0].htmlContent as string;
    const token=html.match(/token=([a-f0-9]{48})/)![1];
    const reset=new FormData();reset.set('token',token);reset.set('neues_passwort','captured-mail-password-123');reset.set('wdh','captured-mail-password-123');
    expect(await passwortSetzenAction(null,reset)).toEqual({ok:true});
    expect(await passwortSetzenAction(null,reset)).toHaveProperty('fehler');
    const row=(await getTestPool()!.query("SELECT passwort_hash,rolle,totp_aktiviert FROM sebo.benutzer WHERE email='recovery@test.invalid'")).rows[0];
    expect(await bcrypt.compare('captured-mail-password-123',row.passwort_hash)).toBe(true);
    expect(row).toMatchObject({rolle:'superadmin',totp_aktiviert:true});
  });
  it('rejects expired, invalid and inactive links and never issues to absent accounts', async()=>{
    const db=getTestPool()!;
    expect(await benutzerSetupTokenSetzen('absent@test.invalid',1)).toBeNull();
    const token=await benutzerSetupTokenSetzen('recovery@test.invalid',-1);
    expect(await benutzerSetupEinloesen(token!,'expired-password-123')).toBe(false);
    expect(await benutzerSetupEinloesen('bad','invalid-password-123')).toBe(false);
    const fresh=await benutzerSetupTokenSetzen('recovery@test.invalid',1);
    await db.query("UPDATE sebo.benutzer SET aktiv=false WHERE email='recovery@test.invalid'");
    expect(await benutzerSetupEinloesen(fresh!,'inactive-password-123')).toBe(false);
    expect(await benutzerSetupTokenSetzen('recovery@test.invalid',1)).toBeNull();
    await db.query("UPDATE sebo.benutzer SET aktiv=true WHERE email='recovery@test.invalid'");
  });
  it('invalidates superseded links and consumes exactly once concurrently',async()=>{
    const old=await benutzerSetupTokenSetzen('recovery@test.invalid',1);
    const fresh=await benutzerSetupTokenSetzen('recovery@test.invalid',1);
    expect(await benutzerSetupEinloesen(old!,'old-link-password-123')).toBe(false);
    const results=await Promise.all([benutzerSetupEinloesen(fresh!,'concurrent-password-123'),benutzerSetupEinloesen(fresh!,'concurrent-password-123')]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });
  it('accepts predeployment invitation tokens without accepting stored SHA256 digests as bearer tokens',async()=>{
    const db=getTestPool()!;
    const legacy='b'.repeat(48);
    await db.query("UPDATE sebo.benutzer SET password_reset_token=$1,password_reset_expires=now()+interval '1 hour' WHERE email='recovery@test.invalid'",[legacy]);
    expect(await benutzerSetupEinloesen(legacy,'legacy-password-123')).toBe(true);
    await benutzerSetupTokenSetzen('recovery@test.invalid',1);
    const row=(await db.query("SELECT password_reset_token FROM sebo.benutzer WHERE email='recovery@test.invalid'")).rows[0];
    expect(await benutzerSetupEinloesen(row.password_reset_token,'digest-password-123')).toBe(false);
  });

  it('removes the just-issued reset token when delivery fails without changing password or role',async()=>{
    await getTestPool()!.query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle) VALUES ('delivery-failure@test.invalid','unchanged-local-hash','admin')");
    delivery.send.mockRejectedValueOnce(new Error('synthetic delivery failure'));
    const log=vi.spyOn(console,'error').mockImplementation(()=>{});
    const request=new FormData();request.set('email','delivery-failure@test.invalid');
    expect(await adminPasswortVergessenAction(null,request)).toEqual({ok:true});
    const row=(await getTestPool()!.query("SELECT password_reset_token,password_reset_expires,passwort_hash,rolle FROM sebo.benutzer WHERE email='delivery-failure@test.invalid'")).rows[0];
    expect(row).toEqual({password_reset_token:null,password_reset_expires:null,passwort_hash:'unchanged-local-hash',rolle:'admin'});
    log.mockRestore();
  });
  it('preserves a newer token issued while the older request delivery fails',async()=>{
    await getTestPool()!.query("INSERT INTO sebo.benutzer(email,passwort_hash,rolle) VALUES ('delivery-race@test.invalid','unchanged-local-hash','admin')");
    let newer='';
    delivery.send.mockImplementationOnce(async()=>{
      newer=(await benutzerSetupTokenSetzen('delivery-race@test.invalid',1))!;
      throw new Error('synthetic older request delivery failure');
    });
    const log=vi.spyOn(console,'error').mockImplementation(()=>{});
    const request=new FormData();request.set('email','delivery-race@test.invalid');
    expect(await adminPasswortVergessenAction(null,request)).toEqual({ok:true});
    expect(newer).toMatch(/^[a-f0-9]{48}$/);
    expect(await benutzerSetupEinloesen(newer,'race-preserved-password-123')).toBe(true);
    log.mockRestore();
  });
});
