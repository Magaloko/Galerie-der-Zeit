"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { setOperatorPreferences } from "@/lib/db/operator-preferences";

/** Menü-Ansicht setzen (Kacheln vs. Liste). */
export async function setMenuViewAction(view: "tiles" | "list"): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session?.user?.id) return { ok: false, error: "Нет прав" };
  try {
    await setOperatorPreferences(session.user.id, { view_style: view });
    revalidatePath("/app", "layout");
    revalidatePath("/tg/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ошибка сохранения" };
  }
}

/** Die 3 mittleren Tab-Bar-Slots setzen (Reihenfolge = Array-Reihenfolge). */
export async function setTabBarAction(keys: string[]): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session?.user?.id) return { ok: false, error: "Нет прав" };
  try {
    await setOperatorPreferences(session.user.id, { module_tabs: keys });
    revalidatePath("/app", "layout");
    revalidatePath("/tg/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ошибка сохранения" };
  }
}

/** Pro-Operator ausgeblendete Menüpunkte setzen. */
export async function setHiddenModulesAction(keys: string[]): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session?.user?.id) return { ok: false, error: "Нет прав" };
  try {
    await setOperatorPreferences(session.user.id, { hidden_modules: keys });
    revalidatePath("/app", "layout");
    revalidatePath("/tg/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ошибка сохранения" };
  }
}
