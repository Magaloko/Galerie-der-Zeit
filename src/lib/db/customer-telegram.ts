import { randomBytes } from "crypto";
import { query } from "./index";
import { customerByEmail } from "./customers";
import type { Customer } from "@/types/commerce";

/* ──────────────────────────────────────────────────────────────────────────
 * Customer-Telegram-Verknüpfung
 *
 * Drei Operationen:
 *  1. token generieren (vom Customer-Profile-Click)
 *  2. token einlösen (vom Webhook beim /start-Command)
 *  3. lookup per chat_id (von Notifications-Lib zum Versenden)
 *  4. Verknüpfung lösen (Customer klickt „Entfernen")
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * Generiert ein 32-Byte-Token (64 hex chars), speichert es als pending-
 * link-token am Customer und returned das Token. Falls schon ein Token
 * noch gültig ist (z.B. doppelter Klick), wird es atomar wiederverwendet.
 * Abgelaufene Links werden ersetzt; die Gültigkeit beträgt 15 Minuten.
 */
export async function customerTelegramTokenGenerieren(
  customerId: string,
): Promise<string> {
  const token = randomBytes(32).toString("hex").slice(0, 48);
  const result = await query<{ telegram_link_token: string }>(
    `UPDATE sebo.customers SET
       telegram_link_token = CASE WHEN telegram_link_token IS NOT NULL AND telegram_link_expires_at > now()
         THEN telegram_link_token ELSE $1 END,
       telegram_link_expires_at = CASE WHEN telegram_link_token IS NOT NULL AND telegram_link_expires_at > now()
         THEN telegram_link_expires_at ELSE now() + interval '15 minutes' END
     WHERE id = $2 AND telegram_chat_id IS NULL RETURNING telegram_link_token`,
    [token, customerId],
  );
  if (!result.rows[0]) throw new Error("Customer unavailable or Telegram already linked");
  return result.rows[0].telegram_link_token;
}

/**
 * Löst ein Token ein: setzt chat_id + username, löscht Token, gibt
 * Customer zurück. Returned null wenn Token unbekannt/bereits verbraucht.
 */
export async function customerTelegramVerknuepfen(
  token: string,
  chatId: number,
  username: string | null,
): Promise<Customer | null> {
  // Race-safe: UPDATE in einem Statement, RETURNING liefert nur wenn Match.
  // Falls bereits ein anderer Customer dieselbe chat_id hat (z.B. zweiter
  // Account selber Telegram-User), würde der unique-index-violation werfen —
  // in dem Fall geben wir null zurück und der User sieht eine Fehlermeldung.
  try {
    const r = await query<Customer>(
      `UPDATE sebo.customers
         SET telegram_chat_id        = $1,
             telegram_username       = $2,
             telegram_link_token     = NULL,
             telegram_link_expires_at = NULL,
             telegram_verknuepft_am  = now()
       WHERE telegram_link_token     = $3
         AND telegram_link_expires_at > now()
         AND telegram_chat_id IS NULL
       RETURNING *`,
      [chatId, username, token],
    );
    return r.rows[0] ?? null;
  } catch (err) {
    console.warn("[customerTelegramVerknuepfen]", err);
    return null;
  }
}

/** Reverse-Lookup für eingehende Bot-Messages: chat_id → Customer */
export async function customerByTelegramChatId(
  chatId: number,
): Promise<Customer | null> {
  const r = await query<Customer>(
    `SELECT * FROM sebo.customers
     WHERE telegram_chat_id = $1 LIMIT 1`,
    [chatId],
  );
  return r.rows[0] ?? null;
}

/**
 * Legt ein Telegram-first-Konto an (Identität = telegram_chat_id, KEINE E-Mail).
 * Idempotent: existiert bereits ein Konto mit dieser chat_id, wird es 1:1
 * zurückgegeben (kein Duplikat). Voraussetzung: Migration 050 (email nullable).
 *
 * agb_akzeptiert_am wird gesetzt — der 1-Tap-„Profil anlegen" ist die Zustimmung.
 */
export async function customerAusTelegramErstellen(input: {
  chatId:   number;
  username: string | null;
  vorname:  string | null;
}): Promise<Customer> {
  const bestehend = await customerByTelegramChatId(input.chatId);
  if (bestehend) return bestehend;

  // Race-sicher: paralleler Doppel-Tap kann zwischen SELECT und INSERT eine
  // zweite Erstellung versuchen. ON CONFLICT auf dem partiellen Unique-Index
  // (chat_id WHERE NOT NULL) → DO NOTHING; bei verlorenem Race laden wir die
  // vom Gewinner erstellte Zeile (kein Throw, kein Duplikat).
  const r = await query<Customer>(
    `INSERT INTO sebo.customers
       (email, passwort_hash, vorname, customer_type,
        telegram_chat_id, telegram_username, telegram_verknuepft_am,
        telegram_notifications_aktiv, agb_akzeptiert_am)
     VALUES (NULL, NULL, $1, 'b2c', $2, $3, now(), true, now())
     ON CONFLICT (telegram_chat_id) WHERE telegram_chat_id IS NOT NULL DO NOTHING
     RETURNING *`,
    [input.vorname, input.chatId, input.username],
  );
  if (r.rows[0]) return r.rows[0];

  const gewinner = await customerByTelegramChatId(input.chatId);
  if (gewinner) return gewinner;
  throw new Error("customerAusTelegramErstellen: Konto konnte nicht erstellt/geladen werden");
}

/**
 * Fügt einem (Telegram-first-) Konto eine E-Mail hinzu, wenn sie noch frei ist.
 * - frei      → email_pending + Bestätigungs-Token, noch KEINE Login-Identität
 * - vergeben  → { ok: false, reason: "taken" } (Caller leitet in Claim-Flow)
 * Erst emailConfirmationEinloesen bindet die Adresse nach Besitznachweis.
 * Ein bestehender Login-E-Mail-Wert kann hier nicht überschrieben werden.
 */
export async function customerEmailHinzufuegen(
  customerId: string,
  email:      string,
): Promise<{ ok: true; token?: string } | { ok: false; reason: "taken" | "already-set" | "db-error" }> {
  const lc = email.trim().toLowerCase();
  try {
    // Schon von einem ANDEREN Konto belegt? (customerByEmail normalisiert + ist CITEXT.)
    const vorhanden = await customerByEmail(lc);
    if (vorhanden && vorhanden.id !== customerId) return { ok: false, reason: "taken" };
    if (vorhanden?.id === customerId) return { ok: true };

    const token = randomBytes(24).toString("hex");
    const result = await query<{ email_confirmation_token: string }>(
      `UPDATE sebo.customers
       SET email_pending = $1,
           email_confirmation_token = CASE WHEN email_pending = $1 AND email_confirmation_token IS NOT NULL
             AND email_confirmation_expires > now() THEN email_confirmation_token ELSE $3 END,
           email_confirmation_expires = CASE WHEN email_pending = $1 AND email_confirmation_token IS NOT NULL
             AND email_confirmation_expires > now() THEN email_confirmation_expires ELSE now() + interval '48 hours' END
       WHERE id = $2 AND email IS NULL RETURNING email_confirmation_token`,
      [lc, customerId, token],
    );
    return result.rows[0] ? { ok: true, token: result.rows[0].email_confirmation_token } : { ok: false, reason: "already-set" };
  } catch (err) {
    // Unique-Race → taken; sonst db-error
    const msg = err instanceof Error ? err.message : String(err);
    if (/unique|duplicate/i.test(msg)) return { ok: false, reason: "taken" };
    console.error("[customerEmailHinzufuegen]", err);
    return { ok: false, reason: "db-error" };
  }
}

/** Verknüpfung lösen (Customer im Profile oder Admin) */
export async function customerTelegramLoesen(customerId: string): Promise<void> {
  await query(
    `UPDATE sebo.customers
       SET telegram_chat_id        = NULL,
           telegram_username       = NULL,
           telegram_link_token     = NULL,
           telegram_link_expires_at = NULL,
           telegram_verknuepft_am  = NULL
     WHERE id = $1`,
    [customerId],
  );
}

/** Notifications-Toggle setzen (Master-Switch) */
export async function customerTelegramNotificationsToggle(
  customerId: string,
  aktiv: boolean,
): Promise<void> {
  await query(
    `UPDATE sebo.customers
       SET telegram_notifications_aktiv = $1
     WHERE id = $2`,
    [aktiv, customerId],
  );
}

/**
 * Liest den Bot-Username aus sebo.kanal_konten für den /start-Deep-Link.
 * Returns null wenn noch kein Bot konfiguriert.
 */
export async function brandBotUsername(): Promise<string | null> {
  const r = await query<{ username: string | null }>(
    `SELECT username FROM sebo.kanal_konten
     WHERE kanal = 'telegram' AND aktiv = true
     ORDER BY id DESC LIMIT 1`,
  );
  return r.rows[0]?.username ?? null;
}
