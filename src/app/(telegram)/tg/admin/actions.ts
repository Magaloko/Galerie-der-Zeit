"use server";

import { revalidatePath } from "next/cache";
import { getWebAppSession } from "@/lib/telegram/webapp-session";
import { query } from "@/lib/db";
import { b2bFreischalten, b2bAblehnen } from "@/lib/db/customer-b2b";
import { couponToggleAktiv } from "@/lib/db/coupons";
import { auszahlungAlsBezahltMarkieren } from "@/lib/db/auszahlungen";
import { produktAktualisieren, produktReservieren, produktReservierungAufheben, produktReservierungVerlaengern, produktErstellen } from "@/lib/db/produkte";
import { orderStatusUpdate } from "@/lib/db/orders";
import { orderSetPaymentStatus } from "@/lib/db/order-payment";
import { orderPaidFinalisierungAnstossen } from "@/lib/payment/paid-effects";
import { kategorieErstellen } from "@/lib/db/kategorien";
import {
  instagramKategorieErstellen,
  instagramPostErstellen,
  instagramPostAktualisieren,
  instagramPostLoeschen,
  instagramPostsSortierungSetzen,
  instagramPostById,
  instagramPostKanalMarkieren,
} from "@/lib/db/instagram-archive";
import { broadcastInstagramInKanal } from "@/lib/telegram/neuheiten";
import { fetchInstagramAutoPreview } from "@/lib/telegram/instagram-preview";
import { adminTelegramNotificationsSetzen, adminProfilKontaktAktualisieren } from "@/lib/db/admin-telegram";
import { extractInstagramUrl, instagramShortcode, instagramTyp } from "@/lib/utils/instagram";
import { auditLog } from "@/lib/db/audit-log";
import { randomUUID } from "crypto";
import { bildVerarbeiten, bildSpeichern } from "@/lib/storage/upload";
import { bildEinfuegen, bildLoeschen, hauptbildSetzen, bilderSortierungAktualisieren } from "@/lib/db/bilder";
import { ProduktUpdateSchema, type ProduktUpdateInput } from "@/lib/utils/validierung";
import { assertKeineDirekteVerkauftMutation } from "@/lib/sales-integrity";
import { publicationMissing } from './produkte/[id]/editor-model';
import { publishReviewedTelegramProduct } from '@/lib/telegram/product-publication';
import { synchronizeProductChannel } from '@/lib/telegram/product-channel-sync';
import type { Produktbild } from '@/types/produkt';
import { revalidatePublicCatalogCache } from '@/lib/cache/public-catalog';
import { saveOrderShipment, retryOrderShippingNotification } from '@/lib/shipping/service';
import { getOrderShippingAdmin } from '@/lib/db/shipping';
import { shippingSavedMessage, shippingCanRetry, shippingNotificationLabel } from '@/lib/shipping/presentation';
import { revalidateShippingViews } from '@/lib/shipping/revalidate';
import type { ShipmentCarrier } from '@/lib/shipping/types';

/* ──────────────────────────────────────────────────────────────────────────
 * Server-Actions für die Admin-Mini-App.
 *
 * Auth: getWebAppSession() liest den telegram-webapp-Session-Cookie und prüft
 * role === "admin". KEINE NextAuth-Session nötig — die Mini-App läuft auf
 * ihrer eigenen Session. Jede Action guarded selbst.
 * ────────────────────────────────────────────────────────────────────────── */

export type ActionRes = { ok: true; message?: string; channelSynced?: boolean; warning?: string; bild?: Produktbild } | { ok: false; error: string };

async function requireTgAdmin(fresh = false): Promise<{ id: string; email?: string | null } | null> {
  const s = await getWebAppSession();
  if (!s || s.role !== "admin") return null;
  if (fresh) {
    if (s.tgId == null) return null;
    const result = await query<{ id: string; email: string | null }>(
      `SELECT id, email FROM sebo.benutzer WHERE id = $1 AND telegram_chat_id = $2
       AND aktiv = true AND rolle IN ('admin', 'superadmin') LIMIT 1`, [s.subjectId, s.tgId],
    );
    return result.rows[0] ?? null;
  }
  return { id: s.subjectId };
}

/* ── Produkt: Preis / Publish / Hide ───────────────────────────────────────── */
export async function produktSchnellEditAction(opts: {
  produktId: string;
  preis?:    number;
  publish?:  boolean;
  hide?:     boolean;
}): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  if (opts.publish) return { ok: false, error: 'Откройте редактор: проверьте товар и подтвердите публикацию.' };

  const sets: string[] = [];
  const vals: unknown[] = [];
  let i = 1;
  if (typeof opts.preis === "number" && opts.preis > 0) { sets.push(`preis = $${i++}`); vals.push(opts.preis); }
  if (opts.publish) sets.push(`aktiv = true`, `b2c_mode = 'visible'`, `veroeffentlicht_am = COALESCE(veroeffentlicht_am, now())`);
  if (opts.hide)    sets.push(`aktiv = false`, `b2c_mode = 'hidden'`);
  if (sets.length === 0) return { ok: false, error: "Нечего менять" };

  vals.push(opts.produktId);
  try {
    const r = await query(`UPDATE sebo.produkte SET ${sets.join(", ")}, aktualisiert_am = now() WHERE id = $${i}`, vals);
    if (!r.rowCount) return { ok: false, error: "Товар не найден" };
    // Auto-Broadcast beim Veröffentlichen (best-effort/einmalig).
    if (opts.publish) {
      const { autoBroadcastBeiPublish } = await import("@/lib/telegram/neuheiten");
      await autoBroadcastBeiPublish(opts.produktId);
    }
    revalidatePath("/tg/admin/produkte");
    revalidatePublicCatalogCache();
    const channel = await synchronizeProductChannel(opts.produktId, false);
    return { ok: true, message: "Обновлено", ...(!channel.ok ? { warning: channel.error } : {}) };
  } catch (err) {
    console.error("[produktSchnellEdit]", err);
    return { ok: false, error: "Ошибка БД" };
  }
}

/* ── Produkt: Reservierung (48h) setzen / aufheben ─────────────────────────── */
export async function produktReservierungTgAction(
  produktId:  string,
  reservieren: boolean,
): Promise<ActionRes> {
  const admin = await requireTgAdmin();
  if (!admin) return { ok: false, error: "Нет прав" };
  try {
    if (reservieren) {
      const ok = await produktReservieren(produktId, 48);
      if (!ok) return { ok: false, error: "Товар продан или уже зарезервирован" };
      await auditLog({ action: "produkt_reserviert", actorEmail: null, entity: produktId, neuWert: { stunden: 48, via: "tg-admin" } });
    } else {
      await produktReservierungAufheben(produktId);
      await auditLog({ action: "produkt_reservierung_aufgehoben", actorEmail: null, entity: produktId, neuWert: { via: "tg-admin" } });
    }
    revalidatePath("/tg/admin/produkte");
    revalidatePath("/tg/admin/reservierungen");
    return { ok: true, message: reservieren ? "Зарезервировано на 48ч" : "Резерв снят" };
  } catch (err) {
    console.error("[produktReservierungTg]", err);
    return { ok: false, error: "Ошибка БД" };
  }
}

/* ── Produkt: aktive Reservierung verlängern (Uhr neu auf 48h) ──────────────── */
export async function produktReservierungVerlaengernTgAction(
  produktId: string,
): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    const ok = await produktReservierungVerlaengern(produktId, 48);
    if (!ok) return { ok: false, error: "Бронь неактивна или товар продан" };
    await auditLog({ action: "produkt_reservierung_verlaengert", actorEmail: null, entity: produktId, neuWert: { stunden: 48, via: "tg-admin" } });
    revalidatePath("/tg/admin/produkte");
    revalidatePath("/tg/admin/reservierungen");
    return { ok: true, message: "Продлено на 48ч" };
  } catch (err) {
    console.error("[produktReservierungVerlaengernTg]", err);
    return { ok: false, error: "Ошибка БД" };
  }
}

/* ── Order: als (voll) bezahlt markieren (pending → paid) ───────────────────── */
export async function orderBezahltTgAction(orderId: string): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    await orderStatusUpdate(orderId, "paid", { bezahlt: true });
    // payment_status nachziehen, damit Voll-Zahlung im Lebenszyklus konsistent
    // ist (auch für Anzahlung: partial → paid bei Abholung & Rest).
    await orderSetPaymentStatus(orderId, "paid").catch(() => {});
    await orderPaidFinalisierungAnstossen(orderId);
    await auditLog({ action: "order_bezahlt", actorEmail: null, entity: orderId, neuWert: { via: "tg-admin" } });
    revalidatePath("/tg/admin/orders");
    return { ok: true, message: "Отмечен оплаченным" };
  } catch (err) {
    console.error("[orderBezahltTg]", err);
    return { ok: false, error: "Ошибка БД" };
  }
}

/* ── Order: Anzahlung erhalten (Reserve bestätigen, payment_status → partial) ── */
export async function orderAnzahlungErhaltenTgAction(orderId: string): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    // Setzt payment_status='partial' + anzahlung_bezahlt_am=now() (in der Lib).
    // Order bleibt status='pending' bis Abholung & Rest-Zahlung.
    await orderSetPaymentStatus(orderId, "partial");
    await auditLog({ action: "order_anzahlung_erhalten", actorEmail: null, entity: orderId, neuWert: { via: "tg-admin" } });
    revalidatePath("/tg/admin/orders");
    return { ok: true, message: "Предоплата подтверждена" };
  } catch (err) {
    console.error("[orderAnzahlungErhaltenTg]", err);
    return { ok: false, error: "Ошибка БД" };
  }
}

/* ── Order: als versendet markieren (+ optional Tracking) ──────────────────── */
export async function orderVersendenTgAction(
  orderId:  string,
  tracking?: { nummer: string; url?: string; carrier?: ShipmentCarrier },
): Promise<ActionRes> {
  const admin = await requireTgAdmin(true);
  if (!admin) return { ok: false, error: "Нет прав" };
  try {
    const result = await saveOrderShipment({ orderId, trackingNumber: tracking?.nummer ?? '', trackingUrl: tracking?.url, carrier: tracking?.carrier ?? 'austrian_post', actorId: admin.id, actorEmail: admin.email });
    revalidateShippingViews(orderId);
    return { ok: true, message: shippingSavedMessage(result.notificationStatus) };
  } catch (err) {
    console.error("[orderVersendenTg]", err);
    return { ok: false, error: err instanceof Error ? err.message : 'Не удалось сохранить отправку' };
  }
}

export async function orderShippingRetryTgAction(orderId: string, eventId: string): Promise<ActionRes> {
  const admin = await requireTgAdmin(true);
  if (!admin) return { ok: false, error: 'Нет прав' };
  const notification = (await getOrderShippingAdmin(orderId)).latestNotification;
  if (!notification || notification.eventId !== eventId || !shippingCanRetry(notification.status)) return { ok: false, error: 'Повторная отправка недоступна. Проверьте вручную.' };
  try {
    const status = await retryOrderShippingNotification(orderId, eventId);
    revalidateShippingViews(orderId);
    return { ok: true, message: shippingNotificationLabel(status) };
  } catch (err) { return { ok: false, error: err instanceof Error ? err.message : 'Не удалось повторить уведомление' }; }
}

/* ── Produkt: New-Arrivals-Broadcast in den Kanal ──────────────────────────── */
export async function produktInKanalTgAction(produktId: string): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    const r = await query<{ slug: string; name: string; preis: number; waehrung: string | null; hauptbild_url: string | null }>(
      `SELECT p.slug, p.name, p.preis, p.waehrung,
              COALESCE(p.hauptbild_url,
                (SELECT pb.url FROM sebo.produktbilder pb WHERE pb.produkt_id = p.id ORDER BY pb.ist_hauptbild DESC, pb.sortierung LIMIT 1)
              ) AS hauptbild_url
         FROM sebo.produkte p WHERE p.id = $1`,
      [produktId],
    );
    const p = r.rows[0];
    if (!p) return { ok: false, error: "Товар не найден" };

    const { markKanalGepostet } = await import("@/lib/telegram/neuheiten");
    const res = await synchronizeProductChannel(produktId, true);
    if (!res.ok) return { ok: false, error: res.error };
    if (res.posted === false) return { ok: false, error: 'Сначала опубликуйте доступный товар в каталоге.' };

    await markKanalGepostet(produktId);
    await auditLog({ action: "produkt_broadcast_kanal", actorEmail: null, entity: produktId, neuWert: { via: "tg-admin" } });
    return { ok: true, message: "Опубликовано в канал" };
  } catch (err) {
    console.error("[produktInKanalTg]", err);
    return { ok: false, error: "Ошибка отправки" };
  }
}

/* ── B2B: Freischalten / Ablehnen ──────────────────────────────────────────── */
export async function b2bFreischaltenAction(customerId: string): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    await b2bFreischalten(customerId);
    revalidatePath("/tg/admin/b2b");
    return { ok: true, message: "B2B подтверждён" };
  } catch (err) {
    console.error("[b2bFreischalten]", err);
    return { ok: false, error: "Ошибка" };
  }
}

export async function b2bAblehnenAction(customerId: string, grund: string): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    await b2bAblehnen(customerId, grund || "—");
    revalidatePath("/tg/admin/b2b");
    return { ok: true, message: "B2B отклонён" };
  } catch (err) {
    console.error("[b2bAblehnen]", err);
    return { ok: false, error: "Ошибка" };
  }
}

/* ── Coupon: aktiv toggeln ─────────────────────────────────────────────────── */
export async function couponToggleAction(id: string, aktiv: boolean): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    await couponToggleAktiv(id, aktiv);
    revalidatePath("/tg/admin/coupons");
    return { ok: true, message: aktiv ? "Активирован" : "Выключен" };
  } catch (err) {
    console.error("[couponToggle]", err);
    return { ok: false, error: "Ошибка" };
  }
}

/* ── Auszahlung: als bezahlt markieren ─────────────────────────────────────── */
export async function auszahlungBezahltAction(id: string): Promise<ActionRes> {
  const admin = await requireTgAdmin();
  if (!admin) return { ok: false, error: "Нет прав" };
  try {
    await auszahlungAlsBezahltMarkieren(id, admin.id);
    revalidatePath("/tg/admin/auszahlungen");
    return { ok: true, message: "Отмечено как выплачено" };
  } catch (err) {
    console.error("[auszahlungBezahlt]", err);
    return { ok: false, error: "Ошибка" };
  }
}

/* ── Kategorie erstellen ───────────────────────────────────────────────────── */
export async function kategorieErstellenAction(name: string, elternId?: number | null): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  if (!name || name.trim().length < 2) return { ok: false, error: "Название слишком короткое" };
  try {
    await kategorieErstellen({ name: name.trim(), eltern_id: elternId ?? null, aktiv: true });
    revalidatePath("/tg/admin/kategorien");
    return { ok: true, message: "Категория создана" };
  } catch (err) {
    console.error("[kategorieErstellen]", err);
    return { ok: false, error: "Ошибка при создании" };
  }
}

/* ── Produkt: volle Bearbeitung aller Felder ───────────────────────────────── */
export async function produktVollEditAction(
  id: string,
  fields: ProduktUpdateInput,
  reviewedImageIds?: string[],
): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    assertKeineDirekteVerkauftMutation(fields);
    const parsed = ProduktUpdateSchema.safeParse(fields);
    if (!parsed.success) return { ok: false, error: 'Проверьте поля товара: название, цену, валюту и количество.' };
    // The shared schema has creation defaults; partial edits must not apply them.
    fields = Object.fromEntries(Object.keys(fields).filter(key => key in parsed.data).map(key => [key, parsed.data[key as keyof ProduktUpdateInput]])) as ProduktUpdateInput;
    if (reviewedImageIds !== undefined && (!Array.isArray(reviewedImageIds) || reviewedImageIds.length === 0 || reviewedImageIds.length > 100 || reviewedImageIds.some(value => typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)))) {
      return { ok: false, error: 'Обновите фотографии и повторите проверку товара.' };
    }
    let publishReviewed = false;
    if (fields.aktiv === true || fields.b2c_mode === 'visible' || fields.b2c_mode === 'teaser') {
      const current = await query<{ name: string; preis: number; kategorie_id: number | null; image_count: number; pending_photos: number; aktiv: boolean; b2c_mode: string }>(
        `SELECT p.name, p.preis, p.kategorie_id, p.aktiv, p.b2c_mode,
          (SELECT COUNT(*)::int FROM sebo.produktbilder b WHERE b.produkt_id=p.id) AS image_count,
          (SELECT COUNT(*)::int FROM sebo.tg_photo_receipts r JOIN sebo.tg_photo_groups g ON g.id=r.group_id
           WHERE g.produkt_id=p.id AND r.status='pending') AS pending_photos
         FROM sebo.produkte p WHERE p.id=$1`, [id],
      );
      const product = current.rows[0];
      if (!product) return { ok: false, error: 'Товар не найден' };
      if (product.pending_photos > 0) return { ok: false, error: 'Дождитесь обработки полученных фото и обновите редактор перед публикацией.' };
      const missing = publicationMissing({ ...product, ...fields }, product.image_count);
      if (missing.length) return { ok: false, error: missing.join(' · ') };
      publishReviewed = reviewedImageIds !== undefined;
      if ((!product.aktiv || product.b2c_mode === 'hidden') && !publishReviewed) return { ok: false, error: 'Проверьте фотографии и подтвердите публикацию в редакторе.' };
    }
    if (publishReviewed) await publishReviewedTelegramProduct(id, reviewedImageIds!, fields);
    else if (!(await produktAktualisieren(id, fields))) return { ok: false, error: "Товар не найден" };
    const channel = await synchronizeProductChannel(id, publishReviewed);
    revalidatePath(`/tg/admin/produkte/${id}`);
    revalidatePath("/tg/admin/produkte");
    return { ok: true, message: "Сохранено", channelSynced: channel.ok && channel.posted !== false, ...(!channel.ok ? { warning: channel.error } : {}) };
  } catch (err) {
    console.error("[produktVollEdit]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Ошибка БД" };
  }
}

/* ── Produkt-Bild: Upload (FormData mit File) ──────────────────────────────── */
export async function produktBildUploadAction(formData: FormData): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  const produktId = String(formData.get("produktId") ?? "");
  const file      = formData.get("file");
  if (!produktId || !(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Нет файла" };
  }
  try {
    const bild = await bildVerarbeiten(file);
    // Erstes Bild → automatisch Hauptbild
    const vorhandene = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM sebo.produktbilder WHERE produkt_id = $1`, [produktId],
    );
    const istErstes = (vorhandene.rows[0]?.count ?? 0) === 0;
    const neu = await bildEinfuegen({
      produkt_id:    produktId,
      url:           bild.url,
      url_thumb:     bild.url_thumb,
      url_medium:    bild.url_medium,
      url_large:     bild.url_large,
      format:        bild.format,
      ist_hauptbild: istErstes,
      dateigroesse:  bild.dateigroesse,
      breite:        bild.breite,
      hoehe:         bild.hoehe,
      sha256:        bild.sha256,
    });
    if (istErstes) {
      await query(`UPDATE sebo.produkte SET hauptbild_url = $1 WHERE id = $2`, [bild.url, produktId]);
    }
    revalidatePath(`/tg/admin/produkte/${produktId}`);
    revalidatePublicCatalogCache();
    const channel = await synchronizeProductChannel(produktId, false);
    return { ok: true, bild: neu, channelSynced: channel.ok, ...(!channel.ok ? { warning: channel.error } : {}), message: `Фото добавлено (#${neu.sortierung ?? ""})` };
  } catch (err) {
    console.error("[produktBildUpload]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Ошибка загрузки" };
  }
}

/* ── Produkt-Bild: löschen ─────────────────────────────────────────────────── */
export async function produktBildLoeschenAction(bildId: string, produktId: string): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    const geloescht = await bildLoeschen(bildId);
    // Storage-Datei(en) mit aufräumen (Supabase oder Disk) — kein Müll
    if (geloescht?.url) {
      const { bildLoeschenVonDisk } = await import("@/lib/storage/upload");
      await bildLoeschenVonDisk(geloescht.url).catch(() => {});
    }
    revalidatePath(`/tg/admin/produkte/${produktId}`);
    revalidatePublicCatalogCache();
    const channel = await synchronizeProductChannel(produktId, false);
    return { ok: true, channelSynced: channel.ok, ...(!channel.ok ? { warning: channel.error } : {}), message: "Удалено" };
  } catch (err) {
    console.error("[produktBildLoeschen]", err);
    return { ok: false, error: "Ошибка" };
  }
}

/* ── Produkt-Bild: als Hauptbild setzen ────────────────────────────────────── */
export async function produktHauptbildAction(bildId: string, produktId: string, url: string): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    await hauptbildSetzen(bildId, produktId);
    await query(`UPDATE sebo.produkte SET hauptbild_url = $1 WHERE id = $2`, [url, produktId]);
    revalidatePath(`/tg/admin/produkte/${produktId}`);
    revalidatePublicCatalogCache();
    const channel = await synchronizeProductChannel(produktId, false);
    return { ok: true, channelSynced: channel.ok, ...(!channel.ok ? { warning: channel.error } : {}), message: "Главное фото обновлено" };
  } catch (err) {
    console.error("[produktHauptbild]", err);
    return { ok: false, error: "Ошибка" };
  }
}

/* ── CRM-Pipeline: Kunde in andere Stufe verschieben ───────────────────────── */
export async function kundeStageVerschiebenTgAction(customerId: string, stageId: number): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    const { stageAktualisieren } = await import("@/lib/db/crm");
    await stageAktualisieren(customerId, stageId);
    revalidatePath("/tg/admin/pipeline");
    return { ok: true };
  } catch (err) {
    console.error("[kundeStageVerschieben]", err);
    return { ok: false, error: "Ошибка" };
  }
}

/* ── Produkt-Bild: Galerie-Reihenfolge speichern ───────────────────────────── */
export async function produktBildSortierenAction(produktId: string, orderedIds: string[]): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return { ok: false, error: "Пустой список" };
  try {
    await bilderSortierungAktualisieren(orderedIds.map((id, i) => ({ id, sortierung: i })));
    revalidatePath(`/tg/admin/produkte/${produktId}`);
    revalidatePublicCatalogCache();
    const channel = await synchronizeProductChannel(produktId, false);
    return { ok: true, channelSynced: channel.ok, ...(!channel.ok ? { warning: channel.error } : {}) };
  } catch (err) {
    console.error("[produktBildSortieren]", err);
    return { ok: false, error: "Ошибка" };
  }
}

/* ── Instagram-Archiv: Kategorie oder Unterkategorie anlegen ──────────────── */
export async function instagramKategorieCreateAction(
  name: string,
  parentName?: string | null,
): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  if (name.trim().length < 2) return { ok: false, error: "Слишком короткое название" };
  try {
    await instagramKategorieErstellen(name, parentName);
    revalidatePath("/tg/admin/instagram");
    revalidatePath("/tg/instagram");
    return { ok: true, message: parentName ? "Подкатегория создана" : "Категория создана" };
  } catch (err) {
    console.error("[instagramKategorieCreate]", err);
    return { ok: false, error: "Ошибка БД" };
  }
}

/* ── Instagram-Archiv: Post anlegen (Embed-Code oder URL) ──────────────────── */
/* ── Instagram-Archiv: Cover-Bild hochladen (gibt nur die URL zurück) ──────── */
export async function instagramThumbnailUploadAction(
  formData: FormData,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Нет файла" };
  try {
    const bild = await bildVerarbeiten(file);
    // medium-Variante als Cover (gute Balance Größe/Qualität), Fallback Original.
    return { ok: true, url: bild.url_medium ?? bild.url };
  } catch (err) {
    console.error("[instagramThumbnailUpload]", err);
    return { ok: false, error: "Не удалось обработать изображение" };
  }
}

/* ── Instagram-Archiv: Direkt-Upload für Сторис / Видео / Фото с телефона ─── */
export async function instagramMediaUploadAction(
  formData: FormData,
): Promise<{ ok: true; url: string; mediaKind: "image" | "video" } | { ok: false; error: string }> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Нет файла" };
  const isVideo = file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
  try {
    if (isVideo) {
      const uploaded = await bildSpeichern(file);
      return { ok: true, url: uploaded.url, mediaKind: "video" };
    }
    const bild = await bildVerarbeiten(file);
    return { ok: true, url: bild.url_large ?? bild.url_medium ?? bild.url, mediaKind: "image" };
  } catch (err) {
    console.error("[instagramMediaUpload]", err);
    return { ok: false, error: isVideo ? "Не удалось загрузить видео" : "Не удалось обработать фото" };
  }
}

export async function instagramDirectCreateAction(input: {
  typ:          "story" | "reel" | "p";
  urls:         string[];
  kategorieId?: number | null;
  produktId?:   string | null;
  brandId?:     string | null;
  titel?:       string | null;
}): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  const cleanUrls = (input.urls ?? []).map(u => u.trim()).filter(Boolean).slice(0, 20);
  if (cleanUrls.length === 0) return { ok: false, error: "Загрузите хотя бы одно фото или видео" };
  const typ: "story" | "reel" | "p" = input.typ === "reel" || input.typ === "p" ? input.typ : "story";
  try {
    for (const url of cleanUrls) {
      const code = `${typ}_${randomUUID().replace(/-/g, "").slice(0, 10)}`;
      await instagramPostErstellen({
        permalink:    `media://${code}`,
        shortcode:    code,
        typ,
        kategorieId:  input.kategorieId ?? null,
        produktId:    input.produktId ?? null,
        brandId:      input.brandId ?? null,
        titel:        input.titel?.trim() || null,
        thumbnailUrl: url,
        aktiv:        true,
      });
    }
    await auditLog({ action: "instagram_post_erstellt", actorEmail: null, entity: `${typ}:${cleanUrls.length}`, neuWert: { typ, count: cleanUrls.length, via: "tg-admin-direct" } });
    revalidatePath("/tg/admin/instagram");
    revalidatePath("/tg/instagram");
    return { ok: true, message: cleanUrls.length > 1 ? `Добавлено: ${cleanUrls.length}` : "Добавлено в ленту" };
  } catch (err) {
    console.error("[instagramDirectCreate]", err);
    return { ok: false, error: "Ошибка сохранения в БД" };
  }
}

export async function instagramPostCreateAction(input: {
  embedOderUrl: string;
  kategorieId?: number | null;
  produktId?:   string | null;
  brandId?:     string | null;
  titel?:       string | null;
  thumbnailUrl?: string | null;
}): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };

  const permalink = extractInstagramUrl(input.embedOderUrl ?? "");
  if (!permalink) return { ok: false, error: "Не распознан Instagram-эмбед или ссылка" };
  const shortcode = instagramShortcode(permalink);
  const typ       = instagramTyp(permalink);
  if (!shortcode || !typ) return { ok: false, error: "Не удалось разобрать ссылку" };

  let thumbnailUrl = input.thumbnailUrl ?? null;
  let titel = input.titel?.trim() || null;
  if (!thumbnailUrl || !titel) {
    const preview = await fetchInstagramAutoPreview(permalink, {
      fetchCover: !thumbnailUrl,
      fetchTitle: !titel,
    }).catch(() => ({ thumbnailUrl: null, titel: null }));
    if (!thumbnailUrl && preview.thumbnailUrl) thumbnailUrl = preview.thumbnailUrl;
    if (!titel && preview.titel) titel = preview.titel;
  }

  try {
    await instagramPostErstellen({
      permalink, shortcode, typ,
      kategorieId: input.kategorieId ?? null,
      produktId:   input.produktId ?? null,
      brandId:     input.brandId ?? null,
      titel,
      thumbnailUrl,
    });
    await auditLog({ action: "instagram_post_erstellt", actorEmail: null, entity: shortcode, neuWert: { typ, via: "tg-admin" } });
    revalidatePath("/tg/admin/instagram");
    revalidatePath("/tg/instagram");
    return { ok: true, message: "Пост добавлен" };
  } catch (err) {
    const msg = err instanceof Error && /unique|duplicate/i.test(err.message)
      ? "Этот пост уже в архиве"
      : "Ошибка БД";
    console.error("[instagramPostCreate]", err);
    return { ok: false, error: msg };
  }
}

/* ── Instagram-Archiv: Post bearbeiten (Kategorie/Produkt/aktiv/Titel) ─────── */
export async function instagramPostUpdateAction(
  id: string,
  input: { kategorieId?: number | null; produktId?: string | null; brandId?: string | null; titel?: string | null; aktiv?: boolean; sortierung?: number; thumbnailUrl?: string | null },
): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    await instagramPostAktualisieren(id, input);
    revalidatePath("/tg/admin/instagram");
    revalidatePath("/tg/instagram");
    return { ok: true, message: "Сохранено" };
  } catch (err) {
    console.error("[instagramPostUpdate]", err);
    return { ok: false, error: "Ошибка БД" };
  }
}

/* ── Instagram-Archiv: Post löschen ────────────────────────────────────────── */
export async function instagramPostDeleteAction(id: string): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    await instagramPostLoeschen(id);
    revalidatePath("/tg/admin/instagram");
    revalidatePath("/tg/instagram");
    return { ok: true, message: "Удалено" };
  } catch (err) {
    console.error("[instagramPostDelete]", err);
    return { ok: false, error: "Ошибка БД" };
  }
}

/* ── Instagram-Archiv: Reihenfolge speichern (Drag-Sortierung) ─────────────── */
export async function instagramPostsReorderAction(orderedIds: string[]): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return { ok: false, error: "Пустой список" };
  try {
    await instagramPostsSortierungSetzen(orderedIds);
    revalidatePath("/tg/admin/instagram");
    revalidatePath("/tg/instagram");
    return { ok: true };
  } catch (err) {
    console.error("[instagramPostsReorder]", err);
    return { ok: false, error: "Ошибка БД" };
  }
}

/* ── Instagram-Archiv: Cover automatisch aus Instagram nachladen ───────────── */
export async function instagramPostRefreshCoverAction(postId: string): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    const post = await instagramPostById(postId);
    if (!post) return { ok: false, error: "Пост не найден" };
    const preview = await fetchInstagramAutoPreview(post.permalink, {
      fetchCover: true,
      fetchTitle: !post.titel,
    });
    if (!preview.thumbnailUrl) {
      return { ok: false, error: "Не удалось загрузить обложку автоматически" };
    }
    await instagramPostAktualisieren(postId, {
      thumbnailUrl: preview.thumbnailUrl,
      ...(!post.titel && preview.titel ? { titel: preview.titel } : {}),
    });
    revalidatePath("/tg/admin/instagram");
    revalidatePath("/tg/instagram");
    return { ok: true, message: "Обложка загружена" };
  } catch (err) {
    console.error("[instagramPostRefreshCover]", err);
    return { ok: false, error: "Ошибка загрузки обложки" };
  }
}

/* ── Instagram-Archiv: Post in den Telegram-Kanal broadcasten ─────────────── */
export async function instagramPostInKanalTgAction(postId: string): Promise<ActionRes> {
  if (!(await requireTgAdmin())) return { ok: false, error: "Нет прав" };
  try {
    const post = await instagramPostById(postId);
    if (!post) return { ok: false, error: "Пост не найден" };

    const res = await broadcastInstagramInKanal({
      permalink:              post.permalink,
      shortcode:              post.shortcode,
      typ:                    post.typ,
      titel:                  post.titel,
      kategorie_name:         post.kategorie_name,
      produkt_slug:           post.produkt_slug,
      produkt_name:           post.produkt_name,
      thumbnail_url:          post.thumbnail_url,
      produkt_bild_url:       post.produkt_bild_url,
      telegram_video_file_id: post.telegram_video_file_id,
    });
    if (!res.ok) return { ok: false, error: res.error };

    await instagramPostKanalMarkieren(postId);
    await auditLog({ action: "instagram_broadcast_kanal", actorEmail: null, entity: postId, neuWert: { via: "tg-admin", mode: res.mode } });
    revalidatePath("/tg/admin/instagram");
    const msg = res.mode === "video"
      ? "Видео опубликовано в канал"
      : res.mode === "photo"
        ? "Опубликовано в канал с обложкой"
        : "Опубликовано в канал";
    return { ok: true, message: msg };
  } catch (err) {
    console.error("[instagramPostInKanal]", err);
    return { ok: false, error: "Ошибка отправки" };
  }
}

/* ── Produkt: leeren Entwurf anlegen (Mini-App „+ Neый товар") ─────────────────
 * Erstellt ein minimales Draft-Produkt (Platzhalter-Name, Preis=1, aktiv=false,
 * b2c_mode=hidden ⇒ nirgends sichtbar) und gibt die ID zurück. Der Client
 * leitet danach in den bestehenden Editor (/tg/admin/produkte/[id]) weiter, wo
 * Foto-Upload, Preis, Beschreibung etc. gepflegt + via Publish veröffentlicht
 * werden. Spiegelt den Bot-Foto-Flow, nur ohne Foto. */
export async function produktNeuAnlegenTgAction(): Promise<
  { ok: true; id: string } | { ok: false; error: string }
> {
  const admin = await requireTgAdmin();
  if (!admin) return { ok: false, error: "Нет прав" };
  try {
    const platzhalter = `Черновик · ${new Date().toLocaleDateString("ru-RU", {
      day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    })}`;
    const produkt = await produktErstellen(
      {
        name:         platzhalter,
        preis:        1,            // positiv (DB-CHECK) — Admin überschreibt
        zustand:      "gut",
        lagerbestand: 1,
        aktiv:        false,
        b2c_mode:     "hidden",
        waehrung:     "KZT",
        featured:     false,
        verkauft:     false,
        tags:         [],
      } as Parameters<typeof produktErstellen>[0],
      admin.id,
    );
    await auditLog({ action: "produkt_entwurf_erstellt", actorEmail: null, entity: produkt.id, neuWert: { via: "tg-admin" } });
    revalidatePath("/tg/admin/produkte");
    return { ok: true, id: produkt.id };
  } catch (err) {
    console.error("[produktNeuAnlegen]", err);
    return { ok: false, error: "Не удалось создать черновик" };
  }
}

/* ── Admin-Profil: Benachrichtigungen an/aus ──────────────────────────────── */
export async function adminNotificationsToggleAction(aktiv: boolean): Promise<ActionRes> {
  const admin = await requireTgAdmin();
  if (!admin) return { ok: false, error: "Нет прав" };
  try {
    await adminTelegramNotificationsSetzen(admin.id, aktiv);
    revalidatePath("/tg/admin/profil");
    return { ok: true, message: aktiv ? "Уведомления включены" : "Уведомления выключены" };
  } catch (err) {
    console.error("[adminNotificationsToggle]", err);
    return { ok: false, error: "Ошибка" };
  }
}

/* ── Admin-Profil: eigene Kontaktdaten speichern ──────────────────────────── */
export async function adminProfilKontaktAction(input: {
  telefon?:       string | null;
  whatsapp?:      string | null;
  kontakt_kanal?: string | null;
}): Promise<ActionRes> {
  const admin = await requireTgAdmin();
  if (!admin) return { ok: false, error: "Нет прав" };

  const KANAELE = new Set(["telegram", "telefon", "whatsapp", "email"]);
  const clean = (v: string | null | undefined, max = 50): string | null => {
    if (v == null) return null;
    const t = v.trim().slice(0, max);
    return t.length ? t : null;
  };
  const kanalRoh = clean(input.kontakt_kanal, 20);
  const kanal    = kanalRoh && KANAELE.has(kanalRoh) ? kanalRoh : null;

  try {
    await adminProfilKontaktAktualisieren(admin.id, {
      telefon:       clean(input.telefon),
      whatsapp:      clean(input.whatsapp),
      kontakt_kanal: kanal,
    });
    revalidatePath("/tg/admin/profil");
    return { ok: true, message: "Сохранено" };
  } catch (err) {
    console.error("[adminProfilKontakt]", err);
    return { ok: false, error: "Ошибка сохранения" };
  }
}
