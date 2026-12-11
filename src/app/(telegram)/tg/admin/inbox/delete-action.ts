'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireVipAdmin } from '@/lib/vip/auth';
import { deleteTelegramConversation } from '@/lib/db/telegram-inbox';

export async function deleteTelegramConversationAction(input: { id: string; confirmed: boolean }) {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false, error: 'Нет доступа. Войдите как администратор.' };
  const parsed = z.strictObject({ id: z.string().uuid(), confirmed: z.literal(true) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Подтвердите удаление выбранного диалога.' };
  try {
    await deleteTelegramConversation(admin.id, parsed.data.id);
  } catch {
    return { ok: false, error: 'Не удалось удалить диалог. Обновите страницу и попробуйте ещё раз.' };
  }
  for (const path of ['/tg/admin/inbox', `/tg/admin/inbox/${parsed.data.id}`, '/tg/admin', '/app/leads', '/admin/leads', `/app/leads/${parsed.data.id}`, `/admin/leads/${parsed.data.id}`]) {
    revalidatePath(path);
  }
  return { ok: true };
}
