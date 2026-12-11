"use server";

import { z } from "zod";
import { createHash } from "crypto";
import { headers } from "next/headers";
import { benutzerSetupTokenSetzen, benutzerSetupTokenVerwerfen } from "@/lib/db/benutzer";
import { sendEmailStrict } from "@/lib/email";
import { rateLimitAsync } from "@/lib/utils/rate-limit";
import { siteUrl } from "@/lib/site-url";

/** Same acknowledgement for absent, inactive, throttled and deliverable accounts. */
export async function adminPasswortVergessenAction(
  _prev: { ok?: boolean; fehler?: string } | null,
  formData: FormData,
): Promise<{ ok?: boolean; fehler?: string }> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!z.string().email().max(254).safeParse(email).success) {
    return { fehler: "Некорректный e-mail" };
  }
  try {
    const h = await headers();
    const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const digest = (value: string) => createHash("sha256").update(value).digest("hex");
    const ipLimit = await rateLimitAsync(`admin-recovery:ip:${digest(ip)}`, 10, 15 * 60_000);
    const accountLimit = await rateLimitAsync(`admin-recovery:email:${digest(email)}`, 3, 60 * 60_000);
    if (!ipLimit.erlaubt || !accountLimit.erlaubt) return { ok: true };
    const token = await benutzerSetupTokenSetzen(email, 1);
    if (token) {
      try {
        const url = siteUrl(`/passwort-setzen?token=${token}`);
        const safeUrl = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
        await sendEmailStrict({
          to: [{ email }],
          subject: "Сброс пароля администратора — Galerie der Zeit",
          htmlContent: `<p>Для установки нового пароля администратора откройте ссылку (действует 1 час, один раз):</p><p><a href="${safeUrl}">Установить пароль</a></p><p>Если вы не запрашивали сброс, проигнорируйте это письмо.</p>`,
          tags: ["admin-password-reset"],
        });
      } catch {
        // Never log provider errors or bearer links. Do not clear a newer token.
        await benutzerSetupTokenVerwerfen(email, token);
        throw new Error("Recovery link preparation or delivery failed");
      }
    }
  } catch {
    // Provider exceptions may contain mail bodies / bearer URLs. Never log them.
    console.error("[admin-recovery] request or delivery failed");
  }
  return { ok: true };
}
