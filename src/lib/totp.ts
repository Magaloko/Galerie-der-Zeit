import { TOTP, Secret } from "otpauth";
import crypto from "crypto";

const ISSUER = "Galerie der Zeit";

/** Erzeugt ein neues TOTP-Secret + otpauth:// URI. */
export function createTOTP(email: string): { secret: string; uri: string } {
  const secret = new Secret({ size: 32 });
  const totp = new TOTP({
    issuer: ISSUER,
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  });
  return { secret: secret.base32, uri: totp.toString() };
}

/** Erzeugt aktuellen TOTP-Code (nur für Tests/Validierung). */
export function generateTOTPCode(secret: string): string {
  const totp = new TOTP({ secret: Secret.fromBase32(secret) });
  return totp.generate();
}

/** Prüft einen 6-stelligen TOTP-Code gegen ein Secret. */
export function verifyTOTP(secret: string, token: string): boolean {
  if (!/^\d{6}$/.test(token)) return false;
  const totp = new TOTP({ secret: Secret.fromBase32(secret) });
  const delta = totp.validate({ token, window: 1 });
  return delta !== null;
}

/** Erzeugt 10 Backup-Codes (8 Zeichen, alphanumerisch). */
export function generateBackupCodes(count = 10): string[] {
  return Array.from({ length: count }, () =>
    crypto.randomBytes(6).toString("base64url").slice(0, 8).toUpperCase()
  );
}
