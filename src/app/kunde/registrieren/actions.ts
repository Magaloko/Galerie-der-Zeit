"use server";

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { customerErstellenWennNeu, customerByEmail } from "@/lib/db/customers";
import { emailConfirmationTokenSetzen } from "@/lib/db/customer-auth";
import { sendEmail } from "@/lib/email";
import { emailBestaetigungMail } from "@/lib/email/customer-templates";
import { siteUrl } from "@/lib/site-url";

const BaseSchema = z.object({
  vorname:  z.string().min(2).max(100),
  nachname: z.string().min(2).max(100),
  email:    z.string().email(),
  passwort: z.string().min(8),
  passwort_wdh: z.string().min(8),
  agb_akzeptiert: z.literal("on", { message: "Please accept the terms and privacy policy" }),
}).refine(d => d.passwort === d.passwort_wdh, {
  message: "Passwords do not match",
  path:    ["passwort_wdh"],
});

export type RegistrierungsState = {
  errors?:  Record<string, string[]>;
  fehler?:  string;
} | null;

export async function customerRegistrierenAction(
  _prev: RegistrierungsState,
  formData: FormData
): Promise<RegistrierungsState> {
  const tab = formData.get("tab") === "business" ? "business" : "privat";
  if (tab === "business") return { fehler: "Business applications are currently closed." };

  const raw = {
    vorname:        formData.get("vorname"),
    nachname:       formData.get("nachname"),
    email:          formData.get("email"),
    passwort:       formData.get("passwort"),
    passwort_wdh:   formData.get("passwort_wdh"),
    agb_akzeptiert: formData.get("agb_akzeptiert"),
  };

  const parsed = BaseSchema.safeParse(raw);

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  const data = parsed.data;

  // Schnelle, freundliche Vorabprüfung (UX) …
  const existing = await customerByEmail(data.email);
  if (existing) {
    return { fehler: "This email is already registered. Sign in or reset your password." };
  }

  const passwortHash = await bcrypt.hash(data.passwort, 12);
  // … die eigentliche Race-Absicherung läuft atomar in der DB (ON CONFLICT DO
  // NOTHING). Bei einem parallelen Zweit-Request → null, kein Überschreiben /
  // kein Token-Reset des bestehenden Accounts.
  const customer = await customerErstellenWennNeu({
    email:          data.email,
    passwort_hash:  passwortHash,
    vorname:        data.vorname,
    nachname:       data.nachname,
    customer_type:  "b2c",
    agb_akzeptiert: true,
  });
  if (!customer) {
    return { fehler: "This email is already registered. Sign in or reset your password." };
  }

  // E-Mail-Bestätigungs-Mail
  const token = await emailConfirmationTokenSetzen(customer.id);
  const url   = siteUrl(`/kunde/bestaetigt?token=${token}`);
  sendEmail({
    to: [{ email: customer.email!, name: `${customer.vorname} ${customer.nachname}` }],
    subject: "Confirm your email · Galerie der Zeit",
    htmlContent: emailBestaetigungMail(customer.vorname ?? "", url),
    tags: ["customer-confirm"],
  }).catch(err => console.error("[Registrierung] Brevo:", err));

  redirect(`/kunde/registrieren/erfolg?tab=${tab}`);
}
