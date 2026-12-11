import { query } from "./index";
import { randomBytes } from "crypto";

const TOKEN_BYTES = 24;

/** Server-only password account lookup; email is optional for Telegram accounts. */
export async function customerPasswortKontoById(customerId: string) {
  const result = await query<{ id: string; passwort_hash: string | null }>(
    `SELECT id, passwort_hash FROM sebo.customers WHERE id = $1`,
    [customerId]
  );
  return result.rows[0] ?? null;
}

/** Bestätigungs-Token für E-Mail generieren + speichern */
export async function emailConfirmationTokenSetzen(
  customerId: string,
  validHours = 48
): Promise<string> {
  const token = randomBytes(TOKEN_BYTES).toString("hex");
  await query(
    `UPDATE sebo.customers
     SET email_confirmation_token = $1,
         email_confirmation_expires = now() + ($2 || ' hours')::interval
     WHERE id = $3`,
    [token, validHours, customerId]
  );
  return token;
}

/** Token einlösen → setzt email_bestaetigt_am */
export async function emailConfirmationEinloesen(token: string): Promise<string | null> {
  const r = await query<{ id: string }>(
    `UPDATE sebo.customers
     SET email = COALESCE(email, email_pending),
         email_pending = NULL,
         email_bestaetigt_am = now(),
         email_confirmation_token = NULL,
         email_confirmation_expires = NULL
     WHERE email_confirmation_token = $1
       AND email_confirmation_expires > now()
     RETURNING id`,
    [token]
  );
  return r.rows[0]?.id ?? null;
}

/** Passwort-Reset-Token generieren */
export async function passwortResetTokenSetzen(
  email: string,
  validHours = 2
): Promise<string | null> {
  const token = randomBytes(TOKEN_BYTES).toString("hex");
  const r = await query<{ id: string }>(
    `UPDATE sebo.customers
     SET password_reset_token = $1,
         password_reset_expires = now() + ($2 || ' hours')::interval
     WHERE email = $3
     RETURNING id`,
    [token, validHours, email.toLowerCase()]
  );
  if (!r.rows[0]) return null;
  return token;
}

/** Reset-Token einlösen + neues Passwort setzen */
export async function passwortResetEinloesen(
  token: string,
  neuerHash: string
): Promise<boolean> {
  const r = await query(
    `UPDATE sebo.customers
     SET passwort_hash = $1,
         auth_version = auth_version + 1,
         password_reset_token = NULL,
         password_reset_expires = NULL,
         telegram_chat_id = CASE WHEN email_bestaetigt_am IS NULL THEN NULL ELSE telegram_chat_id END,
         telegram_username = CASE WHEN email_bestaetigt_am IS NULL THEN NULL ELSE telegram_username END,
         telegram_verknuepft_am = CASE WHEN email_bestaetigt_am IS NULL THEN NULL ELSE telegram_verknuepft_am END,
         telegram_link_token = NULL,
         telegram_link_expires_at = NULL,
         telegram_claim_token = NULL,
         telegram_claim_chat_id = NULL,
         telegram_claim_username = NULL,
         telegram_claim_expires_at = NULL,
         email_pending = NULL,
         email_confirmation_token = NULL,
         email_confirmation_expires = NULL,
         email_bestaetigt_am = COALESCE(email_bestaetigt_am, now())
     WHERE password_reset_token = $2
       AND password_reset_expires > now()`,
    [neuerHash, token]
  );
  return (r.rowCount ?? 0) > 0;
}

/** Passwort ändern (eingeloggt) */
export async function customerPasswortAendern(
  customerId: string,
  neuerHash: string
): Promise<void> {
  await query(
    `UPDATE sebo.customers SET passwort_hash = $1 WHERE id = $2`,
    [neuerHash, customerId]
  );
}
