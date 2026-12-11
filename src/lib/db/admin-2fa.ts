import { query } from "@/lib/db";
import type { PoolClient } from "pg";
import { piiEncrypt, piiDecrypt, piiHash } from "@/lib/crypto/pii";
import { createTOTP, verifyTOTP, generateBackupCodes } from "@/lib/totp";

export interface Admin2faStatus {
  enabled: boolean;
  setupPending: boolean;
}

/** Status der 2FA für einen Admin-Benutzer abfragen. */
export async function admin2faStatus(benutzerId: string): Promise<Admin2faStatus> {
  const r = await query<{ totp_aktiviert: boolean; totp_secret: string | null; totp_setup_started_at: string | null }>(
    `SELECT totp_aktiviert, totp_secret, totp_setup_started_at
     FROM sebo.benutzer WHERE id = $1`,
    [benutzerId]
  );
  const row = r.rows[0];
  if (!row) return { enabled: false, setupPending: false };
  return {
    enabled: row.totp_aktiviert,
    setupPending: !row.totp_aktiviert && Boolean(row.totp_secret || row.totp_setup_started_at),
  };
}

/** Startet 2FA-Setup: erzeugt Secret, speichert es verschlüsselt, gibt URI zurück. */
export async function admin2faStartSetup(benutzerId: string, email: string): Promise<{ secret: string; uri: string }> {
  const { secret, uri } = createTOTP(email);
  const encrypted = piiEncrypt(secret);
  await query(
    `UPDATE sebo.benutzer
     SET totp_secret = $1,
         totp_aktiviert = false,
         totp_backup_codes = '{}',
         totp_setup_started_at = now()
     WHERE id = $2`,
    [encrypted, benutzerId]
  );
  return { secret, uri };
}

/** Aktiviert 2FA nach Verifizierung eines Codes. Speichert Backup-Codes gehasht. */
export async function admin2faActivate(benutzerId: string, code: string): Promise<{ backupCodes: string[] } | null> {
  const r = await query<{ totp_secret: string | null }>(
    `SELECT totp_secret FROM sebo.benutzer WHERE id = $1`,
    [benutzerId]
  );
  const encrypted = r.rows[0]?.totp_secret;
  if (!encrypted) return null;
  const secret = piiDecrypt(encrypted);
  if (!verifyTOTP(secret, code)) return null;

  const backupCodes = generateBackupCodes(10);
  const hashed = backupCodes.map(piiHash);
  await query(
    `UPDATE sebo.benutzer
     SET totp_aktiviert = true,
         totp_backup_codes = $1,
         totp_setup_started_at = null
     WHERE id = $2`,
    [hashed, benutzerId]
  );
  return { backupCodes };
}

/** Prüft TOTP-Code (oder Backup-Code) für Login. */
export async function admin2faVerify(benutzerId: string, code: string, client?: PoolClient): Promise<boolean> {
  const execute = client
    ? <T extends object>(sql: string, values?: unknown[]) => client.query<T>(sql, values)
    : query;
  const r = await execute<{
    totp_secret: string | null;
    totp_aktiviert: boolean;
    totp_backup_codes: string[] | null;
  }>(
    `SELECT totp_secret, totp_aktiviert, totp_backup_codes
     FROM sebo.benutzer WHERE id = $1`,
    [benutzerId]
  );
  const row = r.rows[0];
  if (!row || !row.totp_aktiviert) return false;
  if (!row.totp_secret) return false;

  const secret = piiDecrypt(row.totp_secret);
  if (verifyTOTP(secret, code)) return true;

  // Backup-Code prüfen (hash)
  const hash = piiHash(code.toUpperCase());
  if (row.totp_backup_codes?.includes(hash)) {
    // Verwendeten Backup-Code entfernen
    const consumed = await execute(
      `UPDATE sebo.benutzer
       SET totp_backup_codes = array_remove(totp_backup_codes, $1)
       WHERE id = $2 AND totp_aktiviert = true AND $1 = ANY(totp_backup_codes)
       RETURNING id`,
      [hash, benutzerId]
    );
    return (consumed.rowCount ?? 0) === 1;
  }
  return false;
}

/** Deaktiviert 2FA für einen Admin. */
export async function admin2faDisable(benutzerId: string): Promise<void> {
  await query(
    `UPDATE sebo.benutzer
     SET totp_secret = null,
         totp_aktiviert = false,
         totp_backup_codes = '{}',
         totp_setup_started_at = null
     WHERE id = $1`,
    [benutzerId]
  );
}
