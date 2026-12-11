"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { setModuleBulk, PROTECTED_MODULE_KEYS } from "@/lib/db/operator-modules";
import { APP_MODULES } from "@/lib/app-modules";

export type BereicheResult = { ok: true } | { ok: false; fehler: string };

/**
 * Bulk-Save der Modul-Schalter. Checkbox checked = "on", unchecked = fehlt in
 * FormData. Geschützte Module werden nicht ausgelesen (bleiben aktiv).
 */
export async function setModuleBereicheAction(
  _prev: BereicheResult | null,
  formData: FormData,
): Promise<BereicheResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, fehler: "Нет прав" };

  const activateAll = formData.get("__all_on") === "1";

  const updates: Record<string, boolean> = {};
  for (const m of APP_MODULES) {
    if (PROTECTED_MODULE_KEYS.has(m.key)) continue;
    updates[m.key] = activateAll ? true : formData.get(m.key) === "on";
  }

  try {
    await setModuleBulk(updates, session.user.email ?? undefined);
    revalidatePath("/app", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/tg/admin");
    return { ok: true };
  } catch (err) {
    return { ok: false, fehler: err instanceof Error ? err.message : "Ошибка сохранения" };
  }
}
