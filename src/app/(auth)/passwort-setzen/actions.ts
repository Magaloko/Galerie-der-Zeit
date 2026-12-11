"use server";

import { z } from "zod";
import { benutzerSetupEinloesen } from "@/lib/db/benutzer";

/* Öffentliche (token-gated) Server-Action für das Admin-Onboarding: Der neue
 * Admin hat noch kein Passwort und kann sich daher nicht einloggen — diese
 * Aktion braucht KEINE Session, nur ein gültiges Einrichtungs-Token. */

const SetupSchema = z
  .object({
    token:          z.string().min(20),
    neues_passwort: z.string().min(10, "Пароль должен содержать минимум 10 символов"),
    wdh:            z.string(),
  })
  .refine((d) => d.neues_passwort === d.wdh, {
    message: "Пароли не совпадают",
    path:    ["wdh"],
  });

export async function passwortSetzenAction(
  _prev: { ok?: boolean; fehler?: string } | null,
  formData: FormData
): Promise<{ ok?: boolean; fehler?: string }> {
  const parsed = SetupSchema.safeParse({
    token:          formData.get("token"),
    neues_passwort: formData.get("neues_passwort"),
    wdh:            formData.get("wdh"),
  });
  if (!parsed.success) {
    return { fehler: parsed.error.issues[0]?.message ?? "Неверный ввод" };
  }

  const ok = await benutzerSetupEinloesen(parsed.data.token, parsed.data.neues_passwort);
  if (!ok) {
    return { fehler: "Ссылка недействительна или истекла. Обратитесь к администратору." };
  }
  return { ok: true };
}
