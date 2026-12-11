'use server';

import type { Produktbild } from '@/types/produkt';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireVipAdmin } from '@/lib/vip/auth';
import { produktAktualisieren, produktById } from '@/lib/db/produkte';
import { bilderFuerProdukt, hauptbildSetzen } from '@/lib/db/bilder';
import { synchronizeProductChannel } from '@/lib/telegram/product-channel-sync';
import { revalidatePublicCatalogCache } from '@/lib/cache/public-catalog';
import { produktBildUploadAction } from '../actions';

type QuickEditResult = { ok: true; warning?: string } | { ok: false; error: string };
const idSchema = z.string().uuid();
const editSchema = z.strictObject({
  id: idSchema,
  name: z.string().trim().min(2).max(300),
  preis: z.number().finite().positive().multipleOf(0.01),
  versandstandort: z.enum(['unknown', 'almaty', 'austria']),
});
const mainImageSchema = z.strictObject({ id: idSchema, bildId: idSchema });
const denied = { ok: false as const, error: 'Нет доступа. Войдите как администратор.' };

async function finishQuickEdit(id: string): Promise<QuickEditResult> {
  revalidatePublicCatalogCache();
  revalidatePath('/tg/admin/produkte');
  revalidatePath(`/tg/admin/produkte/${id}`);
  revalidatePath('/admin/produkte');
  revalidatePath(`/admin/produkte/${id}`);
  // An edit may update an existing publication; it must never publish a draft.
  try {
    const channel = await synchronizeProductChannel(id, false);
    return channel.ok ? { ok: true } : { ok: true, warning: channel.error };
  } catch {
    return { ok: true, warning: 'Товар сохранён. Не удалось обновить канал; проверьте раздел «Канал».' };
  }
}

export async function saveProductQuickEditAction(input: { id: string; name: string; preis: number; versandstandort: 'unknown' | 'almaty' | 'austria' }): Promise<QuickEditResult> {
  if (!(await requireVipAdmin())) return denied;
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Проверьте название, положительную цену и местонахождение товара.' };
  const { id, name, preis, versandstandort } = parsed.data;
  try {
    // The shared updater atomically merges location into meta and preserves
    // translations, private metadata, availability and publication state.
    const product = await produktAktualisieren(id, { name, preis, versandstandort });
    if (!product) return { ok: false, error: 'Товар не найден' };
  } catch {
    return { ok: false, error: 'Не удалось сохранить товар. Попробуйте ещё раз.' };
  }
  return finishQuickEdit(id);
}

export async function loadProductQuickImagesAction(id: string): Promise<{ ok: true; bilder: Produktbild[] } | { ok: false; error: string }> {
  if (!(await requireVipAdmin())) return denied;
  if (!idSchema.safeParse(id).success) return { ok: false, error: 'Некорректный товар' };
  try {
    if (!(await produktById(id))) return { ok: false, error: 'Товар не найден' };
    return { ok: true, bilder: await bilderFuerProdukt(id) };
  } catch {
    return { ok: false, error: 'Не удалось загрузить фотографии. Попробуйте ещё раз.' };
  }
}

export async function setProductQuickMainImageAction(input: { id: string; bildId: string }): Promise<QuickEditResult> {
  if (!(await requireVipAdmin())) return denied;
  const parsed = mainImageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Некорректный товар или фотография' };
  const { id, bildId } = parsed.data;
  try {
    if (!(await produktById(id))) return { ok: false, error: 'Товар не найден' };
    // This helper checks ownership and reads the URL under the product lock.
    await hauptbildSetzen(bildId, id);
  } catch {
    return { ok: false, error: 'Не удалось выбрать главное фото. Обновите фотографии товара.' };
  }
  return finishQuickEdit(id);
}

export async function uploadProductQuickImageAction(formData: FormData): Promise<Awaited<ReturnType<typeof produktBildUploadAction>>> {
  if (!(await requireVipAdmin())) return denied;
  if (!(formData instanceof FormData)) return { ok: false, error: 'Некорректные данные фотографии' };
  const parsed = idSchema.safeParse(formData.get('produktId'));
  if (!parsed.success) return { ok: false, error: 'Некорректный товар' };
  try {
    if (!(await produktById(parsed.data))) return { ok: false, error: 'Товар не найден' };
  } catch {
    return { ok: false, error: 'Не удалось проверить товар. Попробуйте ещё раз.' };
  }
  return produktBildUploadAction(formData);
}
