"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth/config";
import { bioContactIds, validateBioContacts } from "@/lib/bio-contact";
import { saveBioContacts } from "@/lib/db/bio-contact";

export type BioContactState = { ok?: boolean; error?: string } | null;

export async function saveBioContactsAction(_state: BioContactState, data: FormData): Promise<BioContactState> {
  const session = await auth();
  if (!session || !["admin", "superadmin"].includes(session.user.role)) return { error: "Нет прав" };
  const input = Object.fromEntries(bioContactIds.map(id => [id, data.get(id)]));
  const contacts = validateBioContacts(input);
  if (!contacts) return { error: "Проверьте формат ссылок. Пустые поля скрываются." };
  try {
    await saveBioContacts(contacts);
    revalidatePath("/links");
    revalidatePath("/admin/einstellungen/links");
    return { ok: true };
  } catch (error) {
    console.error("[bio contacts]", error);
    return { error: "Не удалось сохранить. Попробуйте ещё раз." };
  }
}
