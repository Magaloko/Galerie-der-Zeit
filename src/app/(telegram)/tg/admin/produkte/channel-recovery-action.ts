'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireVipAdmin } from '@/lib/vip/auth';
import { clearConfirmedProductChannelPosts, loadProductChannelRecovery, ProductChannelRecoveryBlocked, type ChannelRecoveryPost } from '@/lib/telegram/product-channel-recovery';
import { synchronizeProductChannel } from '@/lib/telegram/product-channel-sync';
import { produktEntfernenAction } from './delete-action';
import { auditLog } from '@/lib/db/audit-log';
import { revalidatePublicCatalogCache } from '@/lib/cache/public-catalog';
import type { ProductRemovalResolution } from '@/lib/telegram/product-delete';

const recoverySchema = z.strictObject({
  id: z.string().uuid(), name: z.string().min(1).max(1000),
  postIds: z.array(z.string().uuid()).min(1).max(100).refine(ids => new Set(ids).size === ids.length),
  confirmedDeleted: z.literal(true), intent: z.enum(['delete', 'publish']),
});

export async function loadProductChannelRecoveryAction(id: string): Promise<{ ok: true; posts: ChannelRecoveryPost[] } | { ok: false; error: string }> {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false, error: 'Нет доступа. Войдите как администратор.' };
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Неверный товар. Обновите страницу.' };
  try { return { ok: true, posts: await loadProductChannelRecovery(id) }; }
  catch { return { ok: false, error: 'Не удалось загрузить публикации. Обновите страницу и проверьте раздел «Канал».' }; }
}

function refreshRecovery(id: string) {
  revalidatePublicCatalogCache();
  revalidatePath('/tg/admin', 'layout');
  revalidatePath('/tg/admin/produkte');
  revalidatePath(`/tg/admin/produkte/${id}`);
  revalidatePath('/tg/admin/kanal');
  revalidatePath('/admin/produkte');
}

export async function recoverProductChannelAction(input: {
  id: string; name: string; postIds: string[]; confirmedDeleted: true; intent: 'delete' | 'publish';
}): Promise<{ ok: true; message: string; posted?: boolean } | { ok: false; error: string; resolution?: ProductRemovalResolution }> {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false as const, error: 'Нет доступа. Войдите как администратор.' };
  const parsed = recoverySchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: 'Подтвердите, что старая публикация и все её фотографии удалены из Telegram.' };
  const data = parsed.data;
  try {
    await clearConfirmedProductChannelPosts({ id: data.id, name: data.name, postIds: data.postIds, intent: data.intent, actorId: admin.id });
  } catch (error) {
    return { ok: false as const, error: error instanceof ProductChannelRecoveryBlocked ? error.message : 'Не удалось сохранить подтверждение удаления публикации. Обновите страницу; повторная отправка не запускалась.' };
  }
  // The confirmation has now been consumed. Even a lost/ambiguous Telegram ACK
  // must retain its new ledger row, never call reset or sync a second time here.
  try {
    if (data.intent === 'delete') {
      const result = await produktEntfernenAction({ id: data.id, name: data.name, confirmed: true });
      if (result.ok) return { ok: true, message: 'Товар удалён. Подтверждение удаления старой публикации сохранено.' };
      return { ok: false, error: 'error' in result ? result.error : 'Не удалось удалить товар. Обновите страницу.',
        ...('resolution' in result && result.resolution ? { resolution: result.resolution } : {}) };
    }
    const result = await synchronizeProductChannel(data.id, true);
    await auditLog({ actorType: 'admin', actorId: admin.id, action: 'product.channel_recovery_publication', resourceType: 'product', resourceId: data.id,
      metadata: { confirmedOldPostIds: data.postIds, ok: result.ok, via: 'tg-admin' } });
    if (!result.ok) return { ...result, error: `${result.error} Подтверждение старой публикации сохранено. Проверьте канал и все фотографии перед новым действием.` };
    if (!result.posted) return { ok: false as const, error: 'Подтверждение сохранено, но новая публикация не подтверждена. Проверьте доступность товара и раздел «Канал».' };
    return { ...result, message: 'Новая публикация создана. Подтверждение удаления старой публикации и всех её фотографий сохранено.' };
  } catch {
    return { ok: false as const, error: 'Подтверждение старой публикации сохранено. Результат действия не подтверждён; обновите страницу и проверьте канал перед повтором.' };
  } finally {
    refreshRecovery(data.id);
  }
}
