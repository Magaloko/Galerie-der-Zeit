"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireVipCustomer } from "@/lib/vip/auth";
import { setVipInterest } from "@/lib/db/vip";

export async function setVipInterestAction(previewId: string, active: boolean): Promise<{ ok: boolean; error?: string }> {
  const customer = await requireVipCustomer();
  if (!customer) return { ok: false, error: "You do not have access to the VIP selection. Please refresh the page." };
  try {
    z.string().uuid().parse(previewId);
    z.boolean().parse(active);
    await setVipInterest(customer.id, previewId, active, customer.tgId);
    revalidatePath("/tg/vip");
    revalidatePath(`/tg/admin/vip/${previewId}`);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not update interest. This preview may no longer be available. Please refresh the page." };
  }
}
