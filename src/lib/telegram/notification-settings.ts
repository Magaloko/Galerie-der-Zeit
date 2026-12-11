import { query } from '@/lib/db';
import { getWebAppSession } from './webapp-session';

export type TelegramSettings = { identityKey: string; role: 'admin' | 'customer'; alerts: boolean; digest: boolean };

async function settingsIdentity() {
  const session = await getWebAppSession();
  if (!session || !session.tgId || !['admin', 'customer'].includes(session.role)) return null;
  return session;
}

export async function loadTelegramSettings(): Promise<TelegramSettings | null> {
  const session = await settingsIdentity();
  if (!session) return null;
  const admin = session.role === 'admin';
  const result = await query<{ alerts: boolean; digest: boolean }>(admin
    ? `SELECT telegram_notifications_aktiv AS alerts, telegram_digest_aktiv AS digest
       FROM sebo.benutzer WHERE id=$1 AND telegram_chat_id=$2 AND aktiv=true AND rolle IN ('admin','superadmin')`
    : `SELECT telegram_notifications_aktiv AS alerts, false AS digest
       FROM sebo.customers WHERE id=$1 AND telegram_chat_id=$2`, [session.subjectId, session.tgId]);
  return result.rows[0] ? { identityKey: `${session.role}:${session.subjectId}:${session.tgId}`, role: session.role, ...result.rows[0] } : null;
}

/** Bind every write to the current Telegram identity in the UPDATE itself. */
export async function saveTelegramSettings(input: { alerts: boolean; digest: boolean }, expectedIdentity?: string): Promise<TelegramSettings> {
  if (typeof input.alerts !== 'boolean' || typeof input.digest !== 'boolean') throw new Error('Invalid preferences');
  const session = await settingsIdentity();
  if (!session) throw new Error('Unauthorized');
  const identityKey = `${session.role}:${session.subjectId}:${session.tgId}`;
  if (expectedIdentity !== undefined && expectedIdentity !== identityKey) throw new Error('Account changed');
  const result = await query<{ alerts: boolean; digest: boolean }>(session.role === 'admin'
    ? `UPDATE sebo.benutzer SET telegram_notifications_aktiv=$3, telegram_digest_aktiv=$4
       WHERE id=$1 AND telegram_chat_id=$2 AND aktiv=true AND rolle IN ('admin','superadmin')
       RETURNING telegram_notifications_aktiv AS alerts, telegram_digest_aktiv AS digest`
    : `UPDATE sebo.customers SET telegram_notifications_aktiv=$3
       WHERE id=$1 AND telegram_chat_id=$2 RETURNING telegram_notifications_aktiv AS alerts, false AS digest`,
    session.role === 'admin'
      ? [session.subjectId, session.tgId, input.alerts, input.digest]
      : [session.subjectId, session.tgId, input.alerts]);
  if (!result.rows[0]) throw new Error('Unauthorized');
  return { identityKey, role: session.role, ...result.rows[0] };
}
