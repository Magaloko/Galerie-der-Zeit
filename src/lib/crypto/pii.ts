import crypto from "crypto";

/**
 * PII-Verschlüsselung für personenbezogene Daten (Adressen, Telefon etc.).
 *
 * Nutzt AES-256-GCM mit einem aus dem App-Key abgeleiteten symmetrischen Key.
 * Alternative wäre pgcrypto pgp_sym_encrypt (wird für IBAN bereits genutzt).
 * Hier App-seitig, damit auch JSON-Strukturen einfach ver-/entschlüsselt werden
 * können, bevor sie an die DB gehen.
 *
 * Env: PII_ENCRYPTION_KEY (min. 32 Bytes, base64 empfohlen).
 * Fallback: IBAN_ENCRYPTION_KEY (bestehend), damit bestehende Deployments
 * nicht sofort kaputt gehen. Sobald PII_ENCRYPTION_KEY explizit gesetzt ist,
 * wird dieser bevorzugt.
 */

const KEY_MIN_LEN = 32;

function getKey(): Buffer {
  const raw = process.env.PII_ENCRYPTION_KEY ?? process.env.IBAN_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error("[PII] PII_ENCRYPTION_KEY oder IBAN_ENCRYPTION_KEY nicht gesetzt");
  }
  // Base64-kodierte Keys haben oft Leerzeichen/Newlines; bereinigen
  const cleaned = raw.replace(/\s/g, "");
  let key: Buffer;
  try {
    key = Buffer.from(cleaned, "base64");
    if (key.length < KEY_MIN_LEN) key = Buffer.from(cleaned, "utf8");
  } catch {
    key = Buffer.from(cleaned, "utf8");
  }
  if (key.length < KEY_MIN_LEN) {
    throw new Error(
      `[PII] Verschlüsselungskey zu kurz (${key.length} Bytes, mindestens ${KEY_MIN_LEN} erforderlich)`
    );
  }
  return key.slice(0, 32);
}

export function piiEncrypt(plainText: string): string {
  if (!plainText) return "";
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Format: base64(iv:authTag:ciphertext)
  const combined = Buffer.concat([iv, authTag, encrypted]);
  return combined.toString("base64");
}

export function piiDecrypt(cipherText: string): string {
  if (!cipherText) return "";
  const key = getKey();
  const combined = Buffer.from(cipherText, "base64");
  const iv = combined.slice(0, 12);
  const authTag = combined.slice(12, 28);
  const encrypted = combined.slice(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

/** Sicheres Hashing für Identifikationsnummern (IIN/BIN). SHA-256 mit Pepper. */
export function piiHash(value: string): string {
  if (!value) return "";
  const key = getKey();
  const normalized = value.replace(/\s/g, "").toUpperCase();
  return crypto.createHmac("sha256", key).update(normalized).digest("hex");
}

/** Kurzer Check, ob ein Wert wie ein verschlüsselter PII-String aussieht. */
export function looksEncrypted(value: string): boolean {
  if (!value || value.length < 32) return false;
  try {
    const buf = Buffer.from(value, "base64");
    return buf.length >= 28;
  } catch {
    return false;
  }
}
