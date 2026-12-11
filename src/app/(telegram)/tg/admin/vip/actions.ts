"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireVipAdmin } from "@/lib/vip/auth";
import { VipSourceLinkError } from "@/lib/vip/source-link";
import { deleteVipImage } from "@/lib/storage/vip-private";
import {
  createVipDraft, saveVipDraft, publishVipPreview, withdrawVipPreview,
  reorderVipImages, deleteVipPreviewImage, getVipChannelPost, type VipDraftInput,
} from "@/lib/db/vip";
import { broadcastVipPreviewInKanal } from "@/lib/telegram/vip-channel";
import { updateVipTask, vipToProductDraft } from "@/lib/db/vip-operations";
import { releaseVipProductImages } from "@/lib/vip/product-images";

export async function releaseVipProductImagesAction(id: string, imageIds: string[]): Promise<Result> {
  if (!await requireVipAdmin()) return denied;
  try {
    uuid.parse(id);
    z.array(uuid).min(1).max(10).parse(imageIds);
    const productId = await releaseVipProductImages(id, imageIds);
    refresh(id);
    revalidatePath(`/tg/admin/produkte/${productId}`);
    revalidatePath('/tg/admin/produkte');
    return { ok: true, id: productId };
  } catch { return { ok: false, error: 'Не удалось перенести фото. Обновите страницу и повторите попытку.' }; }
}

export async function updateVipTaskAction(input: { id: string; status: string; note: string; claim: boolean }): Promise<Result> {
  const admin = await requireVipAdmin();
  if (!admin) return denied;
  try {
    const data = z.object({ id: z.string().uuid(), status: z.enum(['offen', 'in_arbeit', 'erledigt', 'abgebrochen']), note: z.string().max(2000), claim: z.boolean() }).parse(input);
    const previewId = await updateVipTask(admin.id, data.id, data.status, data.note, data.claim);
    refresh(previewId);
    revalidatePath('/tg/admin');
    return { ok: true };
  } catch { return { ok: false, error: 'Не удалось сохранить задачу. Обновите страницу.' }; }
}

export async function vipToProductDraftAction(id: string, existingCode?: string): Promise<Result> {
  if (!await requireVipAdmin()) return denied;
  try {
    uuid.parse(id);
    const code = z.string().trim().max(100).optional().parse(existingCode);
    const productId = await vipToProductDraft(id, code || undefined);
    refresh(id);
    revalidatePath('/tg/admin/produkte');
    return { ok: true, id: productId };
  } catch { return { ok: false, error: 'Не удалось связать товар. Проверьте код: он должен соответствовать одному товару без другой VIP-привязки.' }; }
}

type Result = { ok: boolean; error?: string; id?: string };
const denied: Result = { ok: false, error: "Нет доступа. Откройте приложение через Telegram с учётной записью администратора." };
const uuid = z.string().uuid();

function refresh(id?: string) {
  revalidatePath("/tg/admin/vip");
  if (id) revalidatePath(`/tg/admin/vip/${id}`);
  revalidatePath("/tg/vip", "layout");
}

export async function createVipDraftAction(source: string): Promise<Result> {
  const admin = await requireVipAdmin();
  if (!admin) return denied;
  try {
    const id = await createVipDraft(admin.id, source);
    refresh(id);
    return { ok: true, id };
  } catch (error) {
    return { ok: false, error: error instanceof VipSourceLinkError
      ? "Укажите корректную HTTPS-ссылку без логина и пароля."
      : "Не удалось создать черновик. Повторите попытку." };
  }
}

export async function saveVipDraftAction(id: string, input: VipDraftInput): Promise<Result> {
  const admin = await requireVipAdmin();
  if (!admin) return denied;
  try {
    uuid.parse(id);
    await saveVipDraft(admin.id, id, input);
    refresh(id);
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось сохранить. Проверьте текст, цену и валюту; обновите страницу и повторите попытку." };
  }
}

export async function publishVipPreviewAction(id: string, reviewToken: string): Promise<Result> {
  const admin = await requireVipAdmin();
  if (!admin) return denied;
  try {
    uuid.parse(id);
    z.string().regex(/^[0-9a-f]{64}$/).parse(reviewToken);
    if (!await publishVipPreview(admin.id, id, reviewToken)) return { ok: false,
      error: "Карточка изменилась или не готова к публикации. Обновите и проверьте текст, фото, права и статус закупки." };
    refresh(id);
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось опубликовать. Обновите страницу и повторите попытку." };
  }
}

export async function withdrawVipPreviewAction(id: string): Promise<Result> {
  const admin = await requireVipAdmin();
  if (!admin) return denied;
  try {
    uuid.parse(id);
    await withdrawVipPreview(admin.id, id);
    refresh(id);
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось снять с показа. Обновите страницу и повторите попытку." };
  }
}

export async function postVipPreviewToChannelAction(id: string): Promise<Result> {
  const admin = await requireVipAdmin();
  if (!admin) return denied;
  try {
    uuid.parse(id);
    const product = await getVipChannelPost(id);
    if (!product) return { ok: false, error: "Сначала проверьте и опубликуйте карточку для VIP." };
    const result = await broadcastVipPreviewInKanal(product);
    return result.ok ? { ok: true } : { ok: false, error: result.error };
  } catch {
    return { ok: false, error: "Не удалось опубликовать в Telegram-канале. Повторите попытку." };
  }
}

export async function reorderVipImagesAction(id: string, images: string[]): Promise<Result> {
  const admin = await requireVipAdmin();
  if (!admin) return denied;
  try {
    uuid.parse(id); z.array(uuid).max(10).parse(images);
    await reorderVipImages(admin.id, id, images);
    refresh(id);
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось изменить порядок фото. Обновите страницу и повторите попытку." };
  }
}

export async function deleteVipImageAction(id: string, image: string): Promise<Result> {
  const admin = await requireVipAdmin();
  if (!admin) return denied;
  try {
    uuid.parse(id); uuid.parse(image);
    const key = await deleteVipPreviewImage(admin.id, id, image);
    // Row deletion is durable before bytes are removed; failed storage cleanup
    // leaves an unreachable private object, never a row pointing at missing bytes.
    try { await deleteVipImage(key); } catch { console.error("[VIP media] Private cleanup pending"); }
    refresh(id);
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось удалить фото. Обновите страницу и повторите попытку." };
  }
}
