'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireVipAdmin } from '@/lib/vip/auth';
import { setTelegramProductArchived, ProductArchiveBlocked } from '@/lib/telegram/product-archive';
import { synchronizeProductChannel } from '@/lib/telegram/product-channel-sync';
import { revalidatePublicCatalogCache } from '@/lib/cache/public-catalog';
import { auditLog } from '@/lib/db/audit-log';

export async function produktArchivierenAction(input: { id: string; name: string; operation: 'archive' | 'restore'; confirmed: true }): Promise<{ ok: true; message: string; warning?: string } | { ok: false; error: string }> {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false, error: 'Нет доступа. Войдите как администратор.' };
  const parsed = z.strictObject({ id: z.string().uuid(), name: z.string().min(1).max(1000), operation: z.enum(['archive','restore']), confirmed: z.literal(true) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Подтвердите действие с выбранным товаром.' };
  const { id,name,operation } = parsed.data;
  try { await setTelegramProductArchived(id,name,operation === 'archive',admin.id); }
  catch (error) { return { ok: false, error: error instanceof ProductArchiveBlocked ? error.message : 'Не удалось изменить архив. Попробуйте ещё раз.' }; }
  await auditLog({ actorType: 'admin', actorId: admin.id, action: operation === 'archive' ? 'product.archived' : 'product.restored', resourceType: 'product', resourceId: id, metadata: { name,via:'tg-admin' } });
  revalidatePublicCatalogCache();
  revalidatePath('/tg/admin','layout');
  revalidatePath('/admin/produkte');
  const channel = operation === 'archive' ? await synchronizeProductChannel(id,false) : { ok: true as const };
  return { ok: true, message: operation === 'archive' ? 'Товар убран в архив. История заказов сохранена.' : 'Товар возвращён в список и остаётся скрытым. Для публикации откройте редактор.', ...(!channel.ok ? { warning: channel.error } : {}) };
}
