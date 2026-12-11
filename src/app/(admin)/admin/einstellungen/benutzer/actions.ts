"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth/config";
import {
  benutzerErstellen, benutzerAktualisieren, benutzerLoeschen,
  benutzerSetupTokenSetzen,
  type BenutzerRolle,
} from "@/lib/db/benutzer";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/site-url";

const SETUP_TOKEN_TTL_HOURS = 24;

/** Einladungs-Mail mit Einrichtungs-LINK (kein Klartext-Passwort mehr). */
async function sendeBenutzerSetupLink(email: string, name: string, url: string) {
  await sendEmail({
    to:      [{ email, name }],
    subject: "Добро пожаловать в Admin · Galerie der Zeit",
    htmlContent: `
      <div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;padding:32px;background:#FAF5E9;color:#1A120B">
        <h1 style="color:#C9A86A;font-size:28px;letter-spacing:0.1em">GALERIE der Zeit</h1>
        <p>Привет, ${name}!</p>
        <p>Ваш аккаунт администратора создан. Установите пароль по ссылке ниже —
           она действительна ${SETUP_TOKEN_TTL_HOURS} часа.</p>
        <p style="margin:24px 0">
          <a href="${url}" style="background:#1A120B;color:#FAF5E9;padding:12px 28px;text-decoration:none;letter-spacing:0.15em;text-transform:uppercase;font-size:12px">Установить пароль</a>
        </p>
        <p style="font-size:12px;color:#7A6A55;word-break:break-all">
          Если кнопка не работает, скопируйте ссылку: ${url}
        </p>
        <p style="font-size:12px;color:#7A6A55;margin-top:24px">
          Если письмо пришло по ошибке, проигнорируйте его.
        </p>
      </div>
    `,
  });
}

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

async function requireSuperadmin() {
  const session = await auth();
  if (!session?.user?.role) return null;
  if (session.user.role !== "superadmin") return null;
  return session;
}

export async function benutzerAnlegenAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const session = await requireSuperadmin();
  if (!session) return { ok: false, error: "Только superadmin может управлять пользователями" };

  const email    = String(formData.get("email") ?? "").trim().toLowerCase();
  const name     = String(formData.get("name")  ?? "").trim();
  const rolle    = String(formData.get("rolle") ?? "admin") as BenutzerRolle;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { ok: false, error: "Некорректный e-mail" };
  if (!name || name.length < 2)
    return { ok: false, error: "Укажите имя" };
  if (rolle !== "admin" && rolle !== "superadmin")
    return { ok: false, error: "Некорректная роль" };

  try {
    // Interner, NIE versendeter Zufalls-Platzhalter — der Nutzer setzt sein
    // echtes Passwort über den Einrichtungs-Link (Magic-Link). Bis dahin ist
    // das Konto durch ein unbekanntes High-Entropy-Passwort effektiv gesperrt.
    const platzhalter = randomBytes(24).toString("base64url");
    const neu = await benutzerErstellen({ email, name, passwort: platzhalter, rolle });

    // Einrichtungs-Token + Link-Mail (best-effort, kein Passwort im Klartext).
    const token = await benutzerSetupTokenSetzen(email, SETUP_TOKEN_TTL_HOURS);
    if (token) {
      const url = siteUrl(`/passwort-setzen?token=${token}`);
      sendeBenutzerSetupLink(email, name, url).catch(err =>
        console.error("[Benutzer-Mail]", err)
      );
    }
    revalidatePath("/admin/einstellungen/benutzer");
    return {
      ok: true,
      message: `Пользователь "${neu.name}" создан. Письмо со ссылкой для установки пароля отправлено.`,
    };
  } catch (err: unknown) {
    if (err instanceof Error && /duplicate/i.test(err.message)) {
      return { ok: false, error: "E-mail уже используется" };
    }
    console.error("[benutzerAnlegen]", err);
    return { ok: false, error: "Не удалось создать пользователя" };
  }
}

export async function benutzerStatusAction(
  id: string,
  aktiv: boolean
): Promise<ActionResult> {
  const session = await requireSuperadmin();
  if (!session) return { ok: false, error: "Только superadmin" };
  if (session.user.id === id && !aktiv)
    return { ok: false, error: "Собственный аккаунт нельзя деактивировать" };
  await benutzerAktualisieren(id, { aktiv });
  revalidatePath("/admin/einstellungen/benutzer");
  return { ok: true };
}

export async function benutzerPasswortResetAction(
  id: string,
  neuesPasswort: string
): Promise<ActionResult> {
  const session = await requireSuperadmin();
  if (!session) return { ok: false, error: "Только superadmin" };
  if (!neuesPasswort || neuesPasswort.length < 10)
    return { ok: false, error: "Пароль: минимум 10 символов" };
  await benutzerAktualisieren(id, { passwort: neuesPasswort });
  return { ok: true, message: "Пароль сброшен" };
}

export async function benutzerRolleAction(
  id: string,
  rolle: BenutzerRolle
): Promise<ActionResult> {
  const session = await requireSuperadmin();
  if (!session) return { ok: false, error: "Только superadmin" };
  if (session.user.id === id && rolle !== "superadmin")
    return { ok: false, error: "Нельзя снять собственную роль superadmin" };
  await benutzerAktualisieren(id, { rolle });
  revalidatePath("/admin/einstellungen/benutzer");
  return { ok: true };
}

export async function benutzerDeaktivierenAction(id: string): Promise<ActionResult> {
  const session = await requireSuperadmin();
  if (!session) return { ok: false, error: "Только superadmin" };
  if (session.user.id === id)
    return { ok: false, error: "Собственный аккаунт нельзя удалить" };
  await benutzerLoeschen(id);
  revalidatePath("/admin/einstellungen/benutzer");
  return { ok: true, message: "Пользователь деактивирован" };
}
