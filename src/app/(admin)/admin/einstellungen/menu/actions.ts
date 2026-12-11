"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { setOperatorMenuConfig } from "@/lib/db/operator-menu";
import type { OperatorMenuConfig } from "@/lib/menu-config";

export type MenuConfigResult = { ok: boolean; error?: string };

export async function setMenuConfigAction(cfg: OperatorMenuConfig): Promise<MenuConfigResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };
  try {
    await setOperatorMenuConfig(cfg);
    revalidatePath("/app", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/tg/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ошибка сохранения" };
  }
}
