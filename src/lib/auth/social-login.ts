import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { query, withTransaction } from '@/lib/db';
import { admin2faVerify } from '@/lib/db/admin-2fa';
import type { SocialIdentity } from './social-identity';

export interface SocialLoginInput { accountType: string; password?: string; totpCode?: string }
export interface SocialLoginUser { id: string; email: string | null; name: string; role: 'customer' | 'admin' | 'superadmin'; rolle: 'customer' | 'admin' | 'superadmin' }
interface AccountRow { id:string; email:string|null; name:string; passwort_hash:string|null; rolle:'customer'|'admin'|'superadmin'; totp_aktiviert:boolean; totp_secret:string|null }
const hash = (value: string) => createHash('sha256').update(value).digest('hex');

export async function issueSocialProof(identity: SocialIdentity): Promise<string> {
  const ticket = randomBytes(32).toString('hex');
  await query('DELETE FROM sebo.browser_login_proofs WHERE expires_at < now()');
  await query(`INSERT INTO sebo.browser_login_proofs(token_hash,provider,subject,email) VALUES ($1,$2,$3,$4)`,[hash(ticket),identity.provider,identity.subject,identity.email]);
  return ticket;
}

export async function finishSocialLogin(ticket: string, input: SocialLoginInput): Promise<SocialLoginUser | null> {
  if (!/^[a-f0-9]{64}$/.test(ticket) || !['customer','admin'].includes(input.accountType)) return null;
  return withTransaction(async client => {
    // Lock serializes parallel redemption. No bearer token or provider token in SQL/logs.
    const proof=(await client.query<SocialIdentity>(`SELECT provider,subject,email FROM sebo.browser_login_proofs WHERE token_hash=$1 AND consumed_at IS NULL AND attempts < 5 AND expires_at > now() FOR UPDATE`,[hash(ticket)])).rows[0];
    if (!proof) return null;
    await client.query('UPDATE sebo.browser_login_proofs SET attempts=attempts+1 WHERE token_hash=$1',[hash(ticket)]);
    const admin=input.accountType === 'admin';
    if (proof.provider === 'telegram') {
      // Only the verified Telegram numeric profile id may resolve an existing
      // confirmed bot binding. Never email/sub/username, never create or merge.
      if (!/^[1-9]\d{0,15}$/.test(proof.subject) || !Number.isSafeInteger(Number(proof.subject))) return null;
      const sql=admin
        ? `SELECT id,email,coalesce(name,email) AS name,passwort_hash,rolle,totp_aktiviert,totp_secret FROM sebo.benutzer WHERE telegram_chat_id=$1 AND telegram_verknuepft_am IS NOT NULL AND aktiv=true AND rolle IN ('admin','superadmin') FOR UPDATE`
        : `SELECT id,email,coalesce(vorname,email,'Telegram') AS name,passwort_hash,'customer' AS rolle,false AS totp_aktiviert,NULL AS totp_secret FROM sebo.customers WHERE telegram_chat_id=$1 AND telegram_verknuepft_am IS NOT NULL FOR UPDATE`;
      const rows=(await client.query<AccountRow>(sql,[proof.subject])).rows;
      if (rows.length !== 1) return null;
      const account=rows[0];
      if (account.totp_aktiviert && (!input.totpCode || !(await admin2faVerify(account.id,input.totpCode,client)))) return null;
      await client.query('UPDATE sebo.browser_login_proofs SET consumed_at=now() WHERE token_hash=$1',[hash(ticket)]);
      return {id:account.id,email:account.email,name:account.name,role:account.rolle,rolle:account.rolle};
    }
    if (proof.provider !== 'google') return null;
    const binding=(await client.query<{id:string}>('SELECT coalesce(customer_id,admin_id) AS id FROM sebo.google_browser_identities WHERE subject=$1 AND account_type=$2',[proof.subject,input.accountType])).rows[0];
    const predicate=binding ? 'id=$1' : 'lower(email)=$1';
    const value=binding?.id ?? proof.email;
    // SQL identifiers come only from the validated account type, never from the browser.
    const sql=admin
      ? `SELECT id,email,coalesce(name,email) AS name,passwort_hash,rolle,totp_aktiviert,totp_secret FROM sebo.benutzer WHERE ${predicate} AND aktiv=true AND rolle IN ('admin','superadmin') FOR UPDATE`
      : `SELECT id,email,coalesce(vorname,email) AS name,passwort_hash,'customer' AS rolle,false AS totp_aktiviert,NULL AS totp_secret FROM sebo.customers WHERE ${predicate} FOR UPDATE`;
    const account=(await client.query<AccountRow>(sql,[value])).rows[0];
    if (!account) return null;
    // A verified Google email is only a lookup hint, NEVER sufficient to link.
    if (!binding) {
      if (!input.password || !account.passwort_hash || !(await bcrypt.compare(input.password,account.passwort_hash))) return null;
    }
    if (account.totp_aktiviert && (!input.totpCode || !(await admin2faVerify(account.id,input.totpCode,client)))) return null;
    if (!binding) {
      await client.query(`INSERT INTO sebo.google_browser_identities(subject,account_type,${admin ? 'admin_id' : 'customer_id'}) VALUES ($1,$2,$3)`,[proof.subject,input.accountType,account.id]);
    }
    await client.query('UPDATE sebo.browser_login_proofs SET consumed_at=now() WHERE token_hash=$1',[hash(ticket)]);
    return {id:account.id,email:account.email,name:account.name,role:account.rolle,rolle:account.rolle};
  });
}
