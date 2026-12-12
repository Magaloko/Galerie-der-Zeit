"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/lib/auth/config";
import { customerPasswortAendern, customerPasswortKontoById } from "@/lib/db/customer-auth";

const Schema = z.object({
  altes_passwort:    z.string().min(1),
  neues_passwort:    z.string().min(8, "At least 8 characters"),
  neues_passwort_wdh:z.string(),
}).refine(d => d.neues_passwort === d.neues_passwort_wdh, {
  message: "Passwords do not match",
  path:    ["neues_passwort_wdh"],
});

export async function passwortAendernAction(
  _prev: { ok?: boolean; fehler?: string } | null,
  formData: FormData
): Promise<{ ok?: boolean; fehler?: string }> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "customer") return { fehler: "You are not signed in" };

  const parsed = Schema.safeParse({
    altes_passwort:    formData.get("altes_passwort"),
    neues_passwort:    formData.get("neues_passwort"),
    neues_passwort_wdh:formData.get("neues_passwort_wdh"),
  });
  if (!parsed.success) {
    return { fehler: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const customer = await customerPasswortKontoById(session.user.id);
  if (!customer) return { fehler: "Account not found" };
  if (!customer.passwort_hash) return { fehler: "No password is set for this account yet. Please sign in with Google or Telegram." };

  const ok = await bcrypt.compare(parsed.data.altes_passwort, customer.passwort_hash);
  if (!ok) return { fehler: "Current password is incorrect" };

  const neuerHash = await bcrypt.hash(parsed.data.neues_passwort, 12);
  await customerPasswortAendern(session.user.id, neuerHash);

  return { ok: true };
}
