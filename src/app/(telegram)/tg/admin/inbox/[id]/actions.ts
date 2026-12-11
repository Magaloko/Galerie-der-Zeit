"use server";

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireVipAdmin } from '@/lib/vip/auth';
import { updateTelegramLead } from '@/lib/db/telegram-inbox';

export async function updateTelegramLeadAction(input: { id: string; status: string; note: string; claim: boolean }) {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false, error: 'Нет доступа. Откройте приложение с учётной записью администратора.' };
  const parsed = z.strictObject({ id: z.string().uuid(),
    status: z.enum(['neu', 'gelesen', 'in_arbeit', 'beantwortet', 'qualifiziert', 'verloren', 'archiviert']),
    note: z.string().trim().max(2000), claim: z.boolean(),
  }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Проверьте статус и следующий шаг (не более 2000 символов).' };
  try {
    await updateTelegramLead(admin.id, parsed.data);
    revalidatePath(`/tg/admin/inbox/${parsed.data.id}`);
    revalidatePath('/tg/admin/inbox');
    revalidatePath('/tg/admin');
    revalidatePath('/app/leads');
    return { ok: true };
  } catch { return { ok: false, error: 'Не удалось сохранить. Возможно, сообщение уже назначено другому сотруднику. Обновите страницу.' }; }
}
