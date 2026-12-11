"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireVipAdmin } from "@/lib/vip/auth";
import { setVipMembership } from "@/lib/db/vip";

export async function setVipMembershipAction(customerId: string, active: boolean): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false, error: "Нет доступа. Требуется учётная запись администратора в Telegram." };
  try {
    z.string().uuid().parse(customerId);
    z.boolean().parse(active);
    await setVipMembership(admin.id, customerId, active);
    revalidatePath(`/tg/admin/kunden/${customerId}`);
    revalidatePath("/tg/vip", "layout");
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось изменить VIP-доступ. Проверьте привязку клиента к Telegram и повторите попытку." };
  }
}
