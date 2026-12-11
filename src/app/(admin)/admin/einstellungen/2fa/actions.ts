"use server";

import { requireAdminSession } from "@/lib/auth/config";
import { admin2faStartSetup, admin2faActivate, admin2faDisable, admin2faStatus } from "@/lib/db/admin-2fa";
import { revalidatePath } from "next/cache";

export interface SetupState {
  qrUri?: string;
  secret?: string;
  backupCodes?: string[];
  error?: string;
  success?: string;
}

export async function getAdmin2faStatus(): Promise<{ enabled: boolean; setupPending: boolean }> {
  const session = await requireAdminSession();
  if (!session?.user?.id) return { enabled: false, setupPending: false };
  return admin2faStatus(session.user.id);
}

export async function startAdmin2faSetup(): Promise<SetupState> {
  const session = await requireAdminSession();
  if (!session?.user?.id || !session.user.email) return { error: "Сессия не найдена." };
  try {
    const { secret, uri } = await admin2faStartSetup(session.user.id, session.user.email);
    return { qrUri: uri, secret };
  } catch (err) {
    console.error(err);
    return { error: "Не удалось начать настройку 2FA." };
  }
}

export async function activateAdmin2fa(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const session = await requireAdminSession();
  if (!session?.user?.id) return { error: "Сессия не найдена." };
  const code = (formData.get("code") as string || "").trim();
  if (!/^\d{6}$/.test(code)) return { error: "Введите 6-значный код." };

  const result = await admin2faActivate(session.user.id, code);
  if (!result) return { error: "Неверный код. Попробуйте ещё раз или отсканируйте QR-код заново." };

  revalidatePath("/admin/einstellungen/2fa");
  return { success: "Двухфакторная аутентификация включена.", backupCodes: result.backupCodes };
}

export async function disableAdmin2fa(): Promise<{ error?: string; success?: string }> {
  const session = await requireAdminSession();
  if (!session?.user?.id) return { error: "Сессия не найдена." };
  await admin2faDisable(session.user.id);
  revalidatePath("/admin/einstellungen/2fa");
  return { success: "Двухфакторная аутентификация отключена." };
}
