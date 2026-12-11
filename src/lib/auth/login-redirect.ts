"use server";

import { signIn } from "@/lib/auth/config";
import { AuthError } from "next-auth";
import bcrypt from "bcryptjs";
import { query } from "@/lib/db";
import { admin2faStatus } from "@/lib/db/admin-2fa";

export type LoginResult = {
  ok?: boolean;
  requiresTotp?: boolean;
  redirectTo?: string;
  error?: string;
};

/* ──────────────────────────────────────────────────────────────────────────
 * loginWithRoleRedirect
 *
 * Login + Rollen-basierter Redirect. Neu mit 2FA-Zwischenstopp für Admins:
 *
 * 1. E-Mail + Passwort prüfen.
 * 2. Falls Admin/Superadmin mit aktivierter 2FA und kein totpCode vorhanden:
 *    → { ok: true, requiresTotp: true } (Frontend zeigt TOTP-Eingabe).
 * 3. Falls totpCode vorhanden oder 2FA nicht aktiv:
 *    → signIn("credentials", ...) mit redirectTo /post-login.
 *
 * Der Credentials-Provider (src/lib/auth/config.ts) prüft Passwort + TOTP
 * erneut ( defense-in-depth ).
 * ────────────────────────────────────────────────────────────────────────── */
export async function loginWithRoleRedirect(
  formData: FormData,
  fallback: string
): Promise<LoginResult> {
  const email    = (formData.get("email")    as string || "").trim().toLowerCase();
  const password =  formData.get("password") as string || "";
  const totpCode = (formData.get("totpCode") as string || "").trim();

  // Admin-Passwort + 2FA-Status prüfen
  const adminRes = await query<{
    id: string; email: string; name: string | null;
    passwort_hash: string; rolle: string; aktiv: boolean;
  }>(
    `SELECT id, email, name, passwort_hash, rolle, aktiv
     FROM sebo.benutzer WHERE email = $1 LIMIT 1`,
    [email]
  );
  const admin = adminRes.rows[0];

  if (admin && admin.aktiv) {
    const passwordOk = await bcrypt.compare(password, admin.passwort_hash);
    if (!passwordOk) return { error: "Неверный e-mail или пароль — либо аккаунт не активирован." };

    const status = await admin2faStatus(admin.id);
    if (status.enabled && !totpCode) {
      return { ok: true, requiresTotp: true };
    }

    // Falls 2FA aktiv und Code angegeben: signIn übergibt Code an Credentials-Provider.
    try {
      await signIn("credentials", {
        email,
        password,
        // Auth.js URLSearchParams stringifies undefined as "undefined", which
        // the Credentials schema correctly rejects as an invalid TOTP code.
        totpCode,
        redirectTo: `/post-login?fallback=${encodeURIComponent(fallback)}`,
      });
      return { ok: true, redirectTo: fallback };
    } catch (err) {
      if (err instanceof AuthError) {
        const status = await admin2faStatus(admin.id);
        return {
          error: status.enabled
            ? "Неверный код 2FA или истёкшая сессия."
            : "Неверный e-mail или пароль — либо аккаунт не активирован.",
        };
      }
      throw err; // NEXT_REDIRECT muss propagiert werden
    }
  }

  // Kein Admin: normale Credentials-Anmeldung (Affiliate / Customer)
  try {
    await signIn("credentials", {
      email,
      password,
      redirectTo: `/post-login?fallback=${encodeURIComponent(fallback)}`,
    });
    return { ok: true, redirectTo: fallback };
  } catch (err) {
    if (err instanceof AuthError) {
      return { error: "Неверный e-mail или пароль — либо аккаунт не активирован." };
    }
    throw err;
  }
}
