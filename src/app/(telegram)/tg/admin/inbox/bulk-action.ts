'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireVipAdmin } from '@/lib/vip/auth';
import { mutateTelegramConversations, type InboxOperation } from '@/lib/db/telegram-inbox';

export async function bulkInboxAction(input: { ids: string[]; operation: InboxOperation; confirmed?: boolean }) {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false, error: 'Нет доступа. Войдите как администратор.' };
  const parsed = z.strictObject({
    ids: z.array(z.string().uuid()).min(1).max(20).refine(ids => new Set(ids).size === ids.length),
    operation: z.enum(['archive', 'restore', 'delete']), confirmed: z.boolean().optional(),
  }).refine(value => value.operation !== 'delete' || value.confirmed === true).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Выберите от 1 до 20 диалогов. Удаление нужно подтвердить.' };
  let affected;
  try { affected = await mutateTelegramConversations(admin.id, parsed.data.ids, parsed.data.operation); }
  catch { return { ok: false, error: 'Не удалось обработать диалоги. Обновите страницу и попробуйте ещё раз.' }; }
  for (const path of ['/tg/admin/inbox', '/tg/admin', '/app/leads', '/admin/leads', '/app/kontakt', '/admin/kontakt']) revalidatePath(path);
  for (const id of parsed.data.ids) {
    for (const base of ['/tg/admin/inbox', '/app/leads', '/admin/leads']) revalidatePath(`${base}/${id}`);
  }
  return { ok: true, affected };
}
