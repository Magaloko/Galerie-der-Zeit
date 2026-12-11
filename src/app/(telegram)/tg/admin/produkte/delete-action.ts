'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireVipAdmin } from '@/lib/vip/auth';
import { deleteTelegramProduct, ProductDeleteBlocked, type ProductRemovalResolution } from '@/lib/telegram/product-delete';
import { revalidatePublicCatalogCache } from '@/lib/cache/public-catalog';
import { auditLog } from '@/lib/db/audit-log';

export async function produktEntfernenAction(input: { id: string; name: string; confirmed: true }): Promise<{ ok: true } | { ok: false; error: string; resolution?: ProductRemovalResolution }> {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false, error: 'Нет доступа. Войдите как администратор.' };
  const parsed = z.strictObject({ id: z.string().uuid(), name: z.string().min(1).max(1000), confirmed: z.literal(true) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Подтвердите удаление выбранного товара.' };
  try {
    await deleteTelegramProduct(parsed.data.id, parsed.data.name);
  } catch (error) {
    if (error instanceof ProductDeleteBlocked) return { ok: false, error: error.message, ...(error.resolution ? { resolution: error.resolution } : {}) };
    if (error && typeof error === 'object' && 'code' in error && error.code === '23503') {
      return { ok: false, error: 'Товар связан с другими записями. Используйте «Скрыть».' };
    }
    console.error('[telegram-product-delete]', error);
    return { ok: false, error: 'Не удалось удалить товар. Попробуйте ещё раз.' };
  }
  await auditLog({ actorType: 'admin', actorId: admin.id, action: 'product.deleted', resourceType: 'product', resourceId: input.id, metadata: { name: input.name, via: 'tg-admin' } });
  revalidatePublicCatalogCache();
  revalidatePath('/tg/admin', 'layout');
  revalidatePath('/admin/produkte');
  return { ok: true };
}
