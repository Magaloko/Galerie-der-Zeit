"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { getModuleBase } from "@/lib/module-base-server";
import { customerByEmail, customerErstellen } from "@/lib/db/customers";
import { noteErstellen } from "@/lib/db/crm";
import { passwortResetTokenSetzen } from "@/lib/db/customer-auth";
import { sendEmail } from "@/lib/email";
import { kundeEinladungMail } from "@/lib/email/customer-templates";
import { siteUrl } from "@/lib/site-url";
import { parseKundeForm } from "./schema";

export type KundeAnlegenResult = { ok: false; fehler: string };

/**
 * Legt ein Kundenkonto an. Bei Erfolg redirect auf die Detailseite (wirft
 * NEXT_REDIRECT) — daher wird nur der Fehlerfall als Wert zurückgegeben.
 */
export async function kundeAnlegenAction(
  _prev: KundeAnlegenResult | null,
  formData: FormData,
): Promise<KundeAnlegenResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, fehler: "Нет прав" };

  const parsed = parseKundeForm(formData);
  if (!parsed.success) {
    return { ok: false, fehler: parsed.error.issues[0]?.message ?? "Неверный ввод" };
  }
  const d = parsed.data;

  // Dublettencheck — kein stilles Überschreiben eines bestehenden Kontos.
  const existing = await customerByEmail(d.email);
  if (existing) return { ok: false, fehler: "Клиент с таким e-mail уже существует" };

  const created = await customerErstellen({
    email:          d.email,
    vorname:        d.vorname || undefined,
    nachname:       d.nachname || undefined,
    telefon:        d.telefon || undefined,
    customer_type:  d.customer_type === "b2b" ? "b2b_verified" : "b2c",
    company_name:   d.customer_type === "b2b" ? (d.company_name || undefined) : undefined,
    ust_id:         d.customer_type === "b2b" ? (d.ust_id || undefined) : undefined,
    agb_akzeptiert: false,
  });

  // Interne Notiz → sebo.notes (best-effort, blockiert das Anlegen nicht).
  if (d.notiz && d.notiz.length > 0) {
    await noteErstellen({
      customer_id:  created.id,
      inhalt:       d.notiz,
      // Benutzer-UUID (NICHT E-Mail): notesFuerCustomer joint erstellt_von auf
      // sebo.benutzer.id → so wird der Autor-Name aufgelöst.
      erstellt_von: session.user.id ?? undefined,
    }).catch(err => console.error("[kunde-anlegen] Notiz:", err));
  }

  // Optional: Portal-Einladung (Default an im Formular). Kunde bleibt immer
  // angelegt. Hinweis: sendEmail schluckt Provider-Fehler intern (loggt nur,
  // Promise<void>) → ein fehlgeschlagener Versand ist hier NICHT erkennbar;
  // `mailFail` greift praktisch nur, wenn kein Reset-Token gesetzt werden konnte
  // (sollte direkt nach der Anlage nicht passieren). Das try/catch bleibt als
  // Absicherung, falls sendEmail seinen Vertrag künftig auf "wirft" ändert.
  let mailFail = false;
  if (d.einladen) {
    try {
      const token = await passwortResetTokenSetzen(d.email, 168); // 7 Tage
      if (token) {
        await sendEmail({
          to:          [{ email: d.email, name: d.vorname || d.email }],
          subject:     "Добро пожаловать — Galerie der Zeit",
          htmlContent: kundeEinladungMail(d.vorname || "", siteUrl(`/kunde/passwort-neu?token=${token}`)),
          tags:        ["kunde-einladung"],
        });
      } else {
        mailFail = true;
      }
    } catch (err) {
      console.error("[kunde-anlegen] Einladung:", err);
      mailFail = true;
    }
  }

  const base = await getModuleBase();
  revalidatePath("/admin/kunden");
  revalidatePath("/app/kunden");
  redirect(`${base}/kunden/${created.id}?neu=1${mailFail ? "&mail=fail" : ""}`);
}
