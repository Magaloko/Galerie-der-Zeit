"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth, requireAdminSession } from "@/lib/auth/config";
import { getModuleBase } from "@/lib/module-base-server";
import { produktErstellen, produktAktualisieren, produktLoeschen, produktById, produktReservieren, produktReservierungAufheben, produktEntwurfErstellen, entwuerfeListe } from "@/lib/db/produkte";
import { reestrProduktFinanzenAktualisieren } from "@/lib/db/reestr";
import { query } from "@/lib/db";
import { ProduktCreateSchema, ProduktUpdateSchema } from "@/lib/utils/validierung";
import { fehlendePflichtAttribute } from "@/lib/db/kategorie-attribute";
import { auditLog } from "@/lib/db/audit-log";
import type { Currency } from "@/lib/utils/preis";
import { calculateProductReadiness } from "@/lib/product-readiness";
import { bilderFuerProdukt } from '@/lib/db/bilder';
import { publicationMissing } from '@/app/(telegram)/tg/admin/produkte/[id]/editor-model';
import { publishReviewedTelegramProduct } from '@/lib/telegram/product-publication';
import { synchronizeProductChannel } from '@/lib/telegram/product-channel-sync';
import {
  DIREKTER_VERKAUF_GESPERRT_FEHLER,
  produktMutationBrauchtOrder,
} from "@/lib/sales-integrity";

export type FormState = {
  errors?:  Record<string, string[]>;
  message?: string;
  /** ISO-Zeitstempel der erfolgreichen Speicherung (für Sticky-Save-Bar) */
  savedAt?: string;
  warning?: string;
  published?: boolean;
  visibility?: { aktiv: boolean; b2c_mode: string; status?: "verfuegbar" | "reserviert" | "verkauft" };
} | null;

// ---------------------------------------------------------------------------
// FormData → Input-Struktur (shared zwischen Erstellen + Aktualisieren).
// Wichtig: alle Felder müssen hier auftauchen, sonst gehen sie beim Edit verloren.
// ---------------------------------------------------------------------------
function parseJsonField(v: FormDataEntryValue | null): Record<string,string> | undefined {
  if (!v) return undefined;
  try {
    const parsed = JSON.parse(String(v));
    if (typeof parsed === "object" && parsed !== null) {
      // nur string-Values behalten
      const out: Record<string,string> = {};
      for (const [k, val] of Object.entries(parsed)) {
        if (typeof val === "string" && val.trim().length > 0) out[k] = val;
      }
      return Object.keys(out).length > 0 ? out : undefined;
    }
  } catch { /* fall-through */ }
  return undefined;
}

function parseOptionalNumber(v: FormDataEntryValue | null): number | undefined {
  if (typeof v !== "string" || !v.trim()) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function parseProduktFormData(formData: FormData) {
  const nameI18n   = parseJsonField(formData.get("name_i18n"));
  const kurzI18n   = parseJsonField(formData.get("kurzbeschreibung_i18n"));
  const beschrI18n = parseJsonField(formData.get("beschreibung_i18n"));

  // Default-Werte für name/kurz/beschr.
  // Reihenfolge: i18n.ru → i18n.en/de (erster gesetzter) → plain formData.
  // Wichtig: formData.get() liefert leeren String wenn das Feld da aber leer ist —
  // daher explizit auf .trim().length prüfen statt ?? (greift nur bei null).
  const pickI18n = (m?: Record<string,string>) =>
    m ? (m.ru?.trim() || m.en?.trim() || m.de?.trim() || "") : "";
  const pickPlain = (v: FormDataEntryValue | null) =>
    (typeof v === "string" ? v.trim() : "");

  const nameDefault   = pickI18n(nameI18n)   || pickPlain(formData.get("name"));
  const kurzDefault   = pickI18n(kurzI18n)   || pickPlain(formData.get("kurzbeschreibung"));
  const beschrDefault = pickI18n(beschrI18n) || pickPlain(formData.get("beschreibung"));

  const abmessungen = (() => {
    const breite  = formData.get("abmessungen_breite");
    const hoehe   = formData.get("abmessungen_hoehe");
    const tiefe   = formData.get("abmessungen_tiefe");
    const gewicht = formData.get("abmessungen_gewicht");
    if (!breite && !hoehe && !tiefe && !gewicht) return undefined;
    return {
      breite:  breite  ? Number(breite)  : undefined,
      hoehe:   hoehe   ? Number(hoehe)   : undefined,
      tiefe:   tiefe   ? Number(tiefe)   : undefined,
      gewicht: gewicht ? Number(gewicht) : undefined,
    };
  })();

  const sourcing = (() => {
    const sourceUrl  = pickPlain(formData.get("sourcing_source_url"));
    const sourceName = pickPlain(formData.get("sourcing_source_name"));
    const notes      = pickPlain(formData.get("sourcing_notes"));
    const costUsd    = parseOptionalNumber(formData.get("sourcing_cost_usd"));
    const marginPct  = parseOptionalNumber(formData.get("sourcing_margin_percent"));
    const usdToEur   = parseOptionalNumber(formData.get("sourcing_usd_to_eur"));
    const saleEur    = costUsd != null && marginPct != null && usdToEur != null
      ? Number((costUsd * (1 + marginPct / 100) * usdToEur).toFixed(2))
      : undefined;

    const out: Record<string, unknown> = {};
    if (sourceUrl)  out.source_url = sourceUrl;
    if (sourceName) out.source_name = sourceName;
    if (notes)      out.notes = notes;
    if (costUsd != null)   out.cost_usd = costUsd;
    if (marginPct != null) out.margin_percent = marginPct;
    if (usdToEur != null)  out.usd_to_eur = usdToEur;
    if (saleEur != null)   out.calculated_sale_price_eur = saleEur;
    return Object.keys(out).length > 0 ? out : undefined;
  })();

  return {
    name:             nameDefault,
    slug:             formData.get("slug")           || undefined,
    artikel_code:     formData.get("artikel_code")   || undefined,
    beschreibung:     beschrDefault,
    kurzbeschreibung: kurzDefault,
    name_i18n:             nameI18n ?? (nameDefault ? { ru: nameDefault } : undefined),
    kurzbeschreibung_i18n: kurzI18n ?? (kurzDefault ? { ru: kurzDefault } : undefined),
    beschreibung_i18n:     beschrI18n ?? (beschrDefault ? { ru: beschrDefault } : undefined),
    preis:            formData.get("preis"),
    originalpreis:    formData.get("originalpreis")  || undefined,
    einkaufspreis:    formData.get("einkaufspreis")  || undefined,
    b2b_preis:        formData.get("b2b_preis")      || undefined,
    waehrung:         (formData.get("waehrung") as string | null) || undefined,
    kategorie_id:     formData.get("kategorie_id")   || undefined,
    brand_id:         (formData.get("brand_id") as string | null) || null,
    zustand:          formData.get("zustand"),
    era:              formData.get("era")            || undefined,
    herkunft:         formData.get("herkunft")       || undefined,
    versandstandort:  formData.get("versandstandort") || undefined,
    material:         formData.get("material")       || undefined,
    lagerbestand:     formData.get("lagerbestand"),
    featured:         formData.getAll("featured").includes("true"),
    aktiv:            formData.has("aktiv") ? formData.getAll("aktiv").includes("true") : true,
    b2c_mode:         (formData.get("b2c_mode") as string) || "visible",
    seo_titel:        formData.get("seo_titel")        || undefined,
    seo_beschreibung: formData.get("seo_beschreibung") || undefined,
    tags:             formData.get("tags")             || undefined,
    hauptbild_url:    formData.get("hauptbild_url") || undefined,
    rueckbild_url:    formData.get("rueckbild_url") || undefined,
    video_url:        formData.get("video_url")     || undefined,
    // Instagram-URLs: kommen als mehrere Hidden-Inputs mit selbem name aus
    // InstagramUrlsInput. formData.getAll() liefert das Array.
    // Leere Strings ausfiltern (kommen vor wenn 0 URLs → ein leerer placeholder).
    instagram_urls:   formData.getAll("instagram_urls")
                        .map(v => typeof v === "string" ? v.trim() : "")
                        .filter(v => v.length > 0),
    inhalt_blocks:    (() => {
      const raw = formData.get("inhalt_blocks");
      if (typeof raw !== "string" || !raw.trim()) return [];
      try { const a = JSON.parse(raw); return Array.isArray(a) ? a : []; }
      catch { return []; }
    })(),
    // Kategorie-spezifische Attribut-Werte (KategorieAttributeFelder → ein
    // Hidden-JSON-Feld). Werte können string/number/boolean/Array sein.
    meta_attribute:   (() => {
      const raw = formData.get("meta_attribute");
      if (typeof raw !== "string" || !raw.trim()) return undefined;
      try {
        const o = JSON.parse(raw);
        return o && typeof o === "object" && !Array.isArray(o)
          ? (o as Record<string, unknown>)
          : undefined;
      } catch { return undefined; }
    })(),
    meta_sourcing: sourcing,
    abmessungen,
  };
}

// Kategorie-abhängige Pflichtattribute serverseitig erzwingen. Gibt eine
// FormState-kompatible Errors-Map (Key `attr_<attribut_key>`) zurück, oder
// null wenn alles ausgefüllt ist. Die dynamischen Felder zeigen den Fehler
// inline über denselben Key an.
async function pflichtAttributErrors(
  kategorieId: number | null | undefined,
  metaAttribute: Record<string, unknown> | null | undefined,
): Promise<Record<string, string[]> | null> {
  const fehlend = await fehlendePflichtAttribute(kategorieId, metaAttribute);
  if (fehlend.length === 0) return null;
  return Object.fromEntries(
    fehlend.map(f => [`attr_${f.key}`, [`«${f.label}» — обязательное поле`]]),
  );
}

// ---------------------------------------------------------------------------
// Story-Bild-Upload: Datei → verarbeitet → URL (ohne Galerie-Insert).
// Für Inline-Bilder in der Block-Story.
// ---------------------------------------------------------------------------
export async function storyBildUploadAction(
  formData: FormData,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Нет файла" };
  try {
    const { bildVerarbeiten } = await import("@/lib/storage/upload");
    const bild = await bildVerarbeiten(file);
    return { ok: true, url: bild.url };
  } catch (err) {
    console.error("[storyBildUpload]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Ошибка загрузки" };
  }
}

// ---------------------------------------------------------------------------
// Foto-first-Anlegen: Draft erzeugen und direkt in den Editor springen
// ---------------------------------------------------------------------------
export async function produktEntwurfStartenAction(): Promise<void> {
  const session = await requireAdminSession();
  if (!session) throw new Error("Нет прав");
  const id = await produktEntwurfErstellen();
  const base = await getModuleBase();
  redirect(`${base}/produkte/${id}?neu=1`);
}

// ---------------------------------------------------------------------------
// Produkt erstellen
// ---------------------------------------------------------------------------
export async function produktErstellenAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const session = await requireAdminSession();
  if (!session) return { message: "Нет прав" };

  const parsed = ProduktCreateSchema.safeParse(parseProduktFormData(formData));
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  const pflichtErrors = await pflichtAttributErrors(parsed.data.kategorie_id, parsed.data.meta_attribute);
  if (pflichtErrors) return { errors: pflichtErrors };

  const verkaufsstatus = formData.get("verkaufsstatus");
  const statusChoice =
    verkaufsstatus === "verkauft" || verkaufsstatus === "reserviert" || verkaufsstatus === "verfuegbar"
      ? verkaufsstatus
      : null;
  const isSold = statusChoice === "verkauft";
  const isReserved = statusChoice === "reserviert";

  const produkt = await produktErstellen(
    statusChoice ? { ...parsed.data, aktiv: true, b2c_mode: "visible", lagerbestand: isSold ? 0 : Math.max(1, parsed.data.lagerbestand ?? 1) } : parsed.data,
    session.user.id,
  );
  if (isSold) {
    await reestrProduktFinanzenAktualisieren(produkt.id, {
      verkauft: true,
      lagerbestand: 0,
      reestr_status: "yes",
    });
  } else if (isReserved) {
    await query(
      `UPDATE sebo.produkte
          SET reserviert_bis = now() + interval '48 hours',
              reservierung_erinnert_am = NULL
        WHERE id = $1`,
      [produkt.id],
    );
    await reestrProduktFinanzenAktualisieren(produkt.id, {
      verkauft: false,
      reestr_status: "резерв",
    });
  }
  revalidatePath("/admin/produkte");
  revalidatePath("/admin/produkte/inventory");
  revalidatePath("/app/produkte");
  revalidatePath("/app/produkte/inventory");
  revalidatePath("/katalog");
  revalidatePath("/tg");
  // Direkt zur Edit-Page weiterleiten — dort ist die Bilder-Galerie inline
  // sichtbar, sodass der Admin nahtlos weitermachen kann (Bilder hochladen).
  // ?created=1 → Edit-Page zeigt 1x „Создано"-Toast.
  const base = await getModuleBase();
  redirect(`${base}/produkte/${produkt.id}?created=1`);
}

// ---------------------------------------------------------------------------
// Produkt aktualisieren
// ---------------------------------------------------------------------------
export async function produktAktualisierenAction(
  id: string,
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const session = await requireAdminSession();
  if (!session) return { message: "Нет прав" };

  const parsed = ProduktUpdateSchema.safeParse(parseProduktFormData(formData));
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  const pflichtErrors = await pflichtAttributErrors(parsed.data.kategorie_id, parsed.data.meta_attribute);
  if (pflichtErrors) return { errors: pflichtErrors };

  const verkaufsstatus = formData.get("verkaufsstatus");
  const statusChoice =
    verkaufsstatus === "verkauft" || verkaufsstatus === "reserviert" || verkaufsstatus === "verfuegbar"
      ? verkaufsstatus
      : null;
  const isSold = statusChoice === "verkauft";
  const isReserved = statusChoice === "reserviert";
  const updateData = statusChoice
    ? {
        ...parsed.data,
        aktiv: true,
        b2c_mode: "visible" as const,
        lagerbestand: isSold ? 0 : Math.max(1, parsed.data.lagerbestand ?? 1),
      }
    : parsed.data;

  const publish = formData.get('intent') === 'publish';
  const images = publish ? await bilderFuerProdukt(id) : [];
  if (publish) {
    const missing = publicationMissing({ name: updateData.name ?? '', preis: updateData.preis ?? 0, kategorie_id: updateData.kategorie_id ?? null }, images.length);
    if (missing.length) return { errors: { publication: missing } };
  }
  if (publish) {
    try { await publishReviewedTelegramProduct(id, images.map(image => image.id), updateData); }
    catch (error) { return { errors: { publication: [error instanceof Error ? error.message : 'Не удалось опубликовать товар'] } }; }
  } else {
    await produktAktualisieren(id, updateData);
  }
  if (statusChoice) {
    if (isReserved) {
      await query(
        `UPDATE sebo.produkte
            SET veroeffentlicht_am = COALESCE(veroeffentlicht_am, now()),
                reserviert_bis = CASE
                  WHEN reserviert_bis IS NOT NULL AND reserviert_bis > now() THEN reserviert_bis
                  ELSE now() + interval '48 hours'
                END,
                reservierung_erinnert_am = NULL
          WHERE id = $1`,
        [id],
      );
      await reestrProduktFinanzenAktualisieren(id, {
        verkauft: false,
        lagerbestand: Math.max(1, updateData.lagerbestand ?? 1),
        reestr_status: "резерв",
      });
    } else {
      await query(
        `UPDATE sebo.produkte
            SET veroeffentlicht_am = COALESCE(veroeffentlicht_am, now()),
                reserviert_bis = NULL,
                reserviert_von = NULL,
                reservierung_erinnert_am = NULL
          WHERE id = $1`,
        [id],
      );
      await reestrProduktFinanzenAktualisieren(id, isSold
        ? { verkauft: true, lagerbestand: 0, reestr_status: "yes" }
        : { verkauft: false, lagerbestand: Math.max(1, updateData.lagerbestand ?? 1), reestr_status: "no" });
    }
  }
  // Nur die separate Schaltfläche «В Telegram» (publish) erstellt einen neuen Kanal-Post;
  // «Сохранить» synchronisiert ausschließlich bestehende Posts (z. B. Preis-Update oder «Продано»).
  const channel = await synchronizeProductChannel(id, publish && !isSold && !isReserved);
  revalidatePath('/katalog');
  revalidatePath('/tg');
  revalidatePath('/admin/produkte');
  revalidatePath('/admin/produkte/inventory');
  revalidatePath('/app/produkte');
  revalidatePath('/app/produkte/inventory');
  revalidatePath(`/admin/produkte/${id}`);
  revalidatePath(`/app/produkte/${id}`);
  return {
    message: publish ? "Опубликовано в Telegram" : "Сохранено",
    savedAt: new Date().toISOString(),
    published: publish || (updateData.aktiv === true && updateData.b2c_mode === 'visible'),
    visibility: {
      aktiv: publish || updateData.aktiv === true,
      b2c_mode: publish ? 'visible' : updateData.b2c_mode ?? 'visible',
      ...(statusChoice ? { status: statusChoice } : {}),
    },
    ...(!channel.ok ? { warning: channel.error } : {}),
  };
}

// ---------------------------------------------------------------------------
// KI-Ausfüllen im Vollformular (Editor) — Notizen → strukturierte Felder.
// Nutzt denselben Extraktor wie Schnell-Flow + Entwürfe-Queue. Schreibt direkt
// in die DB; der Editor macht danach router.refresh() und zeigt die gefüllten
// Felder. Quelle: explizite Notizen, sonst Fallback auf Name + Beschreibung.
// ---------------------------------------------------------------------------
export async function produktKiAusfuellenAction(
  id: string,
  notizen: string,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };

  const p = await produktById(id);
  if (!p) return { ok: false, error: "Товар не найден" };

  const quelle = notizen?.trim() || [p.name, p.beschreibung ?? ""].join("\n").trim();
  if (quelle.length < 20) {
    return { ok: false, error: "Слишком мало текста для ИИ — минимум 20 символов" };
  }

  try {
    const { extrahiereProduktDaten, ExtraktorError } = await import("@/lib/ai/produkt-extraktor");
    let daten;
    try {
      daten = await extrahiereProduktDaten(quelle, { kategorieHint: p.kategorie_name ?? undefined });
    } catch (err) {
      if (err instanceof ExtraktorError) return { ok: false, error: err.message };
      throw err;
    }
    await produktAktualisieren(id, {
      name:             daten.name,
      kurzbeschreibung: daten.kurzbeschreibung,
      beschreibung:     daten.beschreibung,
      era:              daten.era ?? undefined,
      herkunft:         daten.herkunft ?? undefined,
      material:         daten.material ?? undefined,
      zustand:          daten.zustand,
      tags:             daten.tags,
      seo_titel:        daten.seo_titel,
      seo_beschreibung: daten.seo_beschreibung,
    });
    revalidatePath(`/admin/produkte/${id}`);
    revalidatePath(`/app/produkte/${id}`);
    return { ok: true };
  } catch (err) {
    console.error("[produktKiAusfuellen]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Ошибка ИИ" };
  }
}

// ---------------------------------------------------------------------------
// Quick-Toggles für Listen-Aktionen — kein redirect, nur revalidatePath
// ---------------------------------------------------------------------------
type ToggleField = "aktiv" | "featured" | "verkauft";

export async function produktQuickToggleAction(
  id:    string,
  feld:  ToggleField,
  value: boolean
): Promise<{ ok: boolean; error?: string; warning?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };

  if (feld === "verkauft" || produktMutationBrauchtOrder(feld)) {
    return { ok: false, error: DIREKTER_VERKAUF_GESPERRT_FEHLER };
  }
  if (!["aktiv", "featured"].includes(feld)) {
    return { ok: false, error: "Ungültiges Feld" };
  }

  try {
    await produktAktualisieren(id, { [feld]: value });
    // Auto-Broadcast beim Veröffentlichen (aktiv → true), best-effort/einmalig.
    if (feld === "aktiv" && value === true) {
      const { autoBroadcastBeiPublish } = await import("@/lib/telegram/neuheiten");
      await autoBroadcastBeiPublish(id);
    }
    revalidatePath("/admin/produkte");
    const channel = await synchronizeProductChannel(id, false);
    return { ok: true, ...(!channel.ok ? { warning: channel.error } : {}) };
  } catch (err) {
    console.error("[quickToggle]", err);
    return { ok: false, error: "Aktualisierung fehlgeschlagen" };
  }
}

// ---------------------------------------------------------------------------
// Reservierung — manuell durch Kurator/Admin (48h Default)
// ---------------------------------------------------------------------------
export async function produktReservierenAction(
  id:      string,
  stunden = 48,
  fuer?:   string,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };

  try {
    const ok = await produktReservieren(id, stunden, fuer ?? null);
    if (!ok) return { ok: false, error: "Товар уже продан или зарезервирован" };
    await auditLog({
      action:     "produkt_reserviert",
      actorEmail: session.user.email ?? null,
      entity:     id,
      neuWert:    { stunden, fuer: fuer ?? null },
    });
    revalidatePath("/admin/produkte");
    return { ok: true };
  } catch (err) {
    console.error("[reservieren]", err);
    return { ok: false, error: "Не удалось зарезервировать" };
  }
}

export async function produktReservierungAufhebenAction(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };

  try {
    await produktReservierungAufheben(id);
    await auditLog({
      action:     "produkt_reservierung_aufgehoben",
      actorEmail: session.user.email ?? null,
      entity:     id,
    });
    revalidatePath("/admin/produkte");
    return { ok: true };
  } catch (err) {
    console.error("[reservierung-aufheben]", err);
    return { ok: false, error: "Не удалось снять резерв" };
  }
}

// ---------------------------------------------------------------------------
// New-Arrivals-Broadcast — Produkt in den Telegram-Kanal posten
// ---------------------------------------------------------------------------
export async function produktInKanalAction(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };

  const produkt = await produktById(id);
  if (!produkt) return { ok: false, error: "Товар не найден" };

  const { broadcastProduktInKanal, markKanalGepostet } = await import("@/lib/telegram/neuheiten");
  const res = await broadcastProduktInKanal({
    slug:          produkt.slug,
    name:          produkt.name,
    preis:         produkt.preis,
    waehrung:      produkt.waehrung,
    hauptbild_url: produkt.hauptbild_url ?? produkt.bilder?.[0]?.url ?? null,
  });
  if (!res.ok) return { ok: false, error: res.error };

  await markKanalGepostet(id);
  await auditLog({
    action:     "produkt_broadcast_kanal",
    actorEmail: session.user.email ?? null,
    entity:     id,
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Kunden-Web-Push — Produkt als Neuheit an alle Push-Abonnenten (audience='customer')
// ---------------------------------------------------------------------------
export async function produktKundenPushAction(
  produktId: string,
): Promise<{ ok: true } | { error: string }> {
  const session = await requireAdminSession();
  if (!session) return { error: "Нет прав" };

  const produkt = await produktById(produktId);
  if (!produkt) return { error: "Товар не найден" };

  try {
    const { formatPreis } = await import("@/lib/utils/preis");
    const { notifyCustomersPush } = await import("@/lib/push/notify");
    await notifyCustomersPush(
      `Новинка: ${produkt.name}`,
      `${formatPreis(produkt.preis, produkt.waehrung as Currency)} · смотреть`,
      `/katalog/${produkt.slug}`,
    );
    await auditLog({
      action:     "produkt_kunden_push",
      actorEmail: session.user.email ?? null,
      entity:     produktId,
    });
    return { ok: true };
  } catch (err) {
    console.error("[produktKundenPush]", err);
    return { error: "Не удалось отправить уведомление" };
  }
}

// ---------------------------------------------------------------------------
// Bulk-Aktionen — Liste von IDs gleichzeitig manipulieren
// ---------------------------------------------------------------------------
type BulkAction = "aktivieren" | "deaktivieren" | "featured_an" | "featured_aus" | "verkauft" | "loeschen";

export async function produktBulkAction(
  ids:    string[],
  action: BulkAction
): Promise<{ ok: boolean; count?: number; error?: string; warning?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };
  if (!Array.isArray(ids) || ids.length === 0) return { ok: false, error: "Keine Auswahl" };
  if (ids.length > 200) return { ok: false, error: "Max 200 pro Bulk" };

  const valid = ids.filter(id => /^[0-9a-f-]{36}$/i.test(id));
  if (valid.length === 0) return { ok: false, error: "Ungültige IDs" };
  if (produktMutationBrauchtOrder(action)) {
    return { ok: false, error: DIREKTER_VERKAUF_GESPERRT_FEHLER };
  }

  try {
    let count = 0;
    let syncFailures = 0;
    for (const id of valid) {
      try {
        switch (action) {
          case "aktivieren": {
            await produktAktualisieren(id, { aktiv: true });
            const { autoBroadcastBeiPublish } = await import("@/lib/telegram/neuheiten");
            await autoBroadcastBeiPublish(id);
            break;
          }
          case "deaktivieren":  await produktAktualisieren(id, { aktiv: false });   break;
          case "featured_an":   await produktAktualisieren(id, { featured: true }); break;
          case "featured_aus":  await produktAktualisieren(id, { featured: false });break;
          case "loeschen":      await produktLoeschen(id); break;
          default: return { ok: false, error: "Unbekannte Aktion" };
        }
        if (action !== 'loeschen') {
          const channel = await synchronizeProductChannel(id, action === 'aktivieren');
          if (!channel.ok) syncFailures++;
        }
        count++;
      } catch (err) {
        console.error("[bulk]", action, id, err);
      }
    }
    revalidatePath("/admin/produkte");
    return { ok: true, count, ...(syncFailures ? {warning:`Изменения сохранены. Не синхронизировано с каналом: ${syncFailures}. Откройте редактор и повторите синхронизацию.`} : {}) };
  } catch (err) {
    console.error("[bulk]", err);
    return { ok: false, error: "Bulk-Operation fehlgeschlagen" };
  }
}

// ---------------------------------------------------------------------------
// Entwürfe-Review-Queue: Veröffentlichen / KI-Ausfüllen / Löschen
// ---------------------------------------------------------------------------
export async function entwurfVeroeffentlichenAction(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };
  const p = await produktById(id);
  if (!p) return { ok: false, error: "Не найдено" };
  if (!(p.preis > 0)) return { ok: false, error: "Укажите цену перед публикацией" };
  try {
    const images = await bilderFuerProdukt(id);
    await publishReviewedTelegramProduct(id, images.map(image => image.id));
    const channel = await synchronizeProductChannel(id, true);
    if (!channel.ok) return { ok: false, error: `Опубликовано в каталоге. ${channel.error}` };
    revalidatePath("/admin/produkte/entwuerfe");
    revalidatePath("/admin/produkte");
    return { ok: true };
  } catch (err) {
    console.error("[entwurfVeroeffentlichen]", err);
    return { ok: false, error: "Не удалось опубликовать" };
  }
}

export async function entwurfKiFuellenAction(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };
  const p = await produktById(id);
  if (!p) return { ok: false, error: "Не найдено" };

  const notizen = [p.name, p.beschreibung ?? ""].join("\n").trim();
  try {
    const { extrahiereProduktDaten, ExtraktorError } = await import("@/lib/ai/produkt-extraktor");
    let daten;
    try {
      daten = await extrahiereProduktDaten(notizen, { kategorieHint: p.kategorie_name ?? undefined });
    } catch (err) {
      if (err instanceof ExtraktorError) return { ok: false, error: err.message };
      throw err;
    }
    await produktAktualisieren(id, {
      name:             daten.name,
      kurzbeschreibung: daten.kurzbeschreibung,
      beschreibung:     daten.beschreibung,
      era:              daten.era ?? undefined,
      herkunft:         daten.herkunft ?? undefined,
      material:         daten.material ?? undefined,
      zustand:          daten.zustand,
      tags:             daten.tags,
      seo_titel:        daten.seo_titel,
      seo_beschreibung: daten.seo_beschreibung,
    });
    revalidatePath("/admin/produkte/entwuerfe");
    return { ok: true };
  } catch (err) {
    console.error("[entwurfKiFuellen]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Ошибка ИИ" };
  }
}

export async function entwurfFeldAction(
  id: string,
  felder: { preis?: number; kategorie_id?: number | null; zustand?: string },
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };
  try {
    const upd: { preis?: number; kategorie_id?: number | null; zustand?: "sehr_gut" | "gut" | "akzeptabel" | "restauriert" } = {};
    if (typeof felder.preis === "number" && felder.preis > 0) upd.preis = felder.preis;
    if (felder.kategorie_id !== undefined) upd.kategorie_id = felder.kategorie_id;
    if (felder.zustand && ["sehr_gut", "gut", "akzeptabel", "restauriert"].includes(felder.zustand)) {
      upd.zustand = felder.zustand as "sehr_gut" | "gut" | "akzeptabel" | "restauriert";
    }
    if (Object.keys(upd).length === 0) return { ok: false, error: "Нечего сохранять" };
    await produktAktualisieren(id, upd);
    revalidatePath("/admin/produkte/entwuerfe");
    return { ok: true };
  } catch (err) {
    console.error("[entwurfFeld]", err);
    return { ok: false, error: "Ошибка сохранения" };
  }
}

export async function entwurfLoeschenAction(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };
  try {
    await produktLoeschen(id);
    revalidatePath("/admin/produkte/entwuerfe");
    return { ok: true };
  } catch (err) {
    console.error("[entwurfLoeschen]", err);
    return { ok: false, error: "Ошибка удаления" };
  }
}

/**
 * Stapel-Veröffentlichen: alle Drafts mit echter Preisangabe (> 1 = kein
 * Platzhalter) live schalten. Schnell (kein KI) → in einer Action sicher.
 */
export async function entwuerfeBatchVeroeffentlichenAction(): Promise<{
  ok: boolean; veroeffentlicht: number; uebersprungen: number; error?: string; warning?: string;
}> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, veroeffentlicht: 0, uebersprungen: 0, error: "Нет прав" };
  try {
    const drafts = await entwuerfeListe(200);
    let pub = 0, skip = 0, syncFailures = 0;
    for (const d of drafts) {
      const readiness = calculateProductReadiness(d);
      if (readiness.missing_required.length > 0) { skip++; continue; }
      const images = await bilderFuerProdukt(d.id);
      await publishReviewedTelegramProduct(d.id, images.map(image => image.id));
      const channel = await synchronizeProductChannel(d.id, true);
      if (!channel.ok) syncFailures++;
      pub++;
    }
    revalidatePath("/admin/produkte/entwuerfe");
    revalidatePath("/admin/produkte");
    return { ok: true, veroeffentlicht: pub, uebersprungen: skip, ...(syncFailures ? {warning:`В каталоге опубликовано: ${pub}. Не синхронизировано с каналом: ${syncFailures}. Повторите синхронизацию в редакторе.`} : {}) };
  } catch (err) {
    console.error("[entwuerfeBatchVeroeffentlichen]", err);
    return { ok: false, veroeffentlicht: 0, uebersprungen: 0, error: "Ошибка" };
  }
}

// ---------------------------------------------------------------------------
// Produkt löschen
// ---------------------------------------------------------------------------
export async function produktLoeschenAction(id: string): Promise<void> {
  const session = await requireAdminSession();
  if (!session) throw new Error("Нет прав");
  // Falls der Artikel im Telegram-Kanal war: zuerst verbergen und Kanal-Post
  // synchronisieren (⏸ Недоступно / Entfernen), erst danach vollständig löschen.
  await produktAktualisieren(id, { aktiv: false, b2c_mode: "hidden" }).catch(() => {});
  await synchronizeProductChannel(id, false).catch(() => {});
  await produktLoeschen(id);
  revalidatePath("/admin/produkte");
  revalidatePath("/admin/produkte/inventory");
  revalidatePath("/app/produkte");
  revalidatePath("/app/produkte/inventory");
  const base = await getModuleBase();
  redirect(`${base}/produkte`);
}

// ---------------------------------------------------------------------------
// Produkt duplizieren — Kopiert alles außer slug/artikel_code, setzt verkauft=false,
// aktiv=false (damit Admin erst editieren kann bevor live)
// ---------------------------------------------------------------------------
export async function produktDuplizierenAction(id: string): Promise<void> {
  const session = await requireAdminSession();
  if (!session) throw new Error("Нет прав");

  const original = await produktById(id);
  if (!original) throw new Error("Produkt nicht gefunden");

  const kopie = await produktErstellen(
    {
      name:             `${original.name} (Kopie)`,
      // slug + artikel_code: leer → wird auto-generiert / bleibt null
      beschreibung:     original.beschreibung      ?? undefined,
      kurzbeschreibung: original.kurzbeschreibung  ?? undefined,
      preis:            original.preis,
      originalpreis:    original.originalpreis     ?? undefined,
      einkaufspreis:    original.einkaufspreis     ?? undefined,
      b2b_preis:        original.b2b_preis         ?? undefined,
      waehrung:         normalisiereCurrency(original.waehrung),
      kategorie_id:     original.kategorie_id      ?? undefined,
      zustand:          original.zustand,
      era:              original.era               ?? undefined,
      herkunft:         original.herkunft          ?? undefined,
      material:         original.material          ?? undefined,
      lagerbestand:     original.lagerbestand,
      featured:         false,
      verkauft:         false,
      aktiv:            false,                       // Kopie startet inaktiv
      b2c_mode:         original.b2c_mode,
      seo_titel:        original.seo_titel         ?? undefined,
      seo_beschreibung: original.seo_beschreibung  ?? undefined,
      tags:             original.tags,
      hauptbild_url:    original.hauptbild_url     ?? undefined,
      rueckbild_url:    original.rueckbild_url     ?? undefined,
      video_url:        original.video_url         ?? undefined,
      abmessungen:      original.abmessungen       ?? undefined,
    },
    session.user.id
  );

  const base = await getModuleBase();
  redirect(`${base}/produkte/${kopie.id}`);
}

function normalisiereCurrency(value: string | null | undefined): Currency {
  return value === "KZT" || value === "EUR" || value === "USD" || value === "RUB"
    ? value
    : "USD";
}
