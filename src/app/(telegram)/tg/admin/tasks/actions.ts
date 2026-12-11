"use server";

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireVipAdmin } from '@/lib/vip/auth';
import { updateTelegramTask } from '@/lib/db/telegram-tasks';
import { taskErstellen } from '@/lib/db/crm';

export async function createTelegramTaskAction(input: {
  title: string; note: string; priority: string; due: string; claim: boolean;
}) {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false, error: 'Нет доступа. Откройте приложение с учётной записью администратора.' };
  const parsed = z.strictObject({
    title: z.string().trim().min(1).max(200), note: z.string().trim().max(2000),
    priority: z.enum(['niedrig', 'normal', 'hoch', 'dringend']),
    due: z.union([z.literal(''), z.string().datetime({ offset: true })]), claim: z.boolean(),
  }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Проверьте название, срок и описание задачи.' };
  try {
    const data = parsed.data;
    await taskErstellen({ titel: data.title, beschreibung: data.note, prioritaet: data.priority,
      faellig_am: data.due || undefined, erstellt_von: admin.id, zugewiesen_an: data.claim ? admin.id : undefined,
      quelle: 'mini-app' });
    revalidatePath('/tg/admin/tasks'); revalidatePath('/tg/admin');
    revalidatePath('/app/crm/tasks'); revalidatePath('/app');
    return { ok: true };
  } catch {
    return { ok: false, error: 'Не удалось создать задачу. Проверьте соединение и повторите попытку.' };
  }
}

export async function updateTelegramTaskAction(input: { id: string; status: string; note: string; claim: boolean }) {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false, error: 'Нет доступа. Откройте приложение с учётной записью администратора.' };
  const parsed = z.strictObject({
    id: z.string().uuid(), status: z.enum(['offen', 'in_arbeit', 'erledigt', 'abgebrochen']),
    note: z.string().trim().max(2000), claim: z.boolean(),
  }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Проверьте статус и следующий шаг (не более 2000 символов).' };
  try {
    const result = await updateTelegramTask(admin.id, parsed.data);
    revalidatePath('/tg/admin/tasks');
    revalidatePath('/tg/admin');
    revalidatePath('/app/crm/tasks');
    if (result.preview_id) {
      revalidatePath(`/tg/admin/vip/${result.preview_id}`);
      revalidatePath('/tg/admin/vip');
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Не удалось сохранить задачу. Возможно, она уже назначена другому сотруднику или VIP-запрос отозван. Обновите страницу.' };
  }
}
