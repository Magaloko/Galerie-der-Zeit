"use server";

import { revalidatePath } from "next/cache";
import { revalidatePublicCatalogCache } from "@/lib/cache/public-catalog";
import { requireAdminSession } from "@/lib/auth/config";
import { auditLog } from "@/lib/db/audit-log";
import { setOperatorPreferences, type ReestrPageSize } from "@/lib/db/operator-preferences";
import {
  eurKursAktualisieren,
  reestrKategorieAnlegen,
  reestrProduktFinanzenAktualisieren,
} from "@/lib/db/reestr";
import type { Waehrung } from "@/lib/db/wechselkurse";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_CURRENCIES = new Set<Waehrung>(["KZT", "EUR", "USD", "RUB"]);

export type ReestrActionResult = {
  ok: boolean;
  fehler?: string;
};

/**
 * Aktualisiert den globalen EUR/KZT-Wechselkurs aus der Reestr-Toolbar.
 */
export async function reestrEurKursSpeichernAction(
  rateToKzt: number,
): Promise<ReestrActionResult> {
  const session = await requireAdminSession();
  if (!session) {
    return { ok: false, fehler: "Unauthorized" };
  }
  if (!Number.isFinite(rateToKzt) || rateToKzt <= 1 || rateToKzt > 100000) {
    return { ok: false, fehler: "Please enter a valid EUR/KZT rate (e.g. 502.74)" };
  }

  const rounded = Math.round(rateToKzt * 10000) / 10000;
  try {
    await eurKursAktualisieren(rounded);
    await auditLog({
      actorType: "admin",
      actorId: session.user.id,
      actorEmail: session.user.email ?? undefined,
      action: "wechselkurs.update",
      resourceType: "settings",
      resourceId: "EUR",
      metadata: { rate_to_kzt: rounded, quelle: "reestr" },
    });
    revalidatePath("/admin/produkte/inventory");
    revalidatePath("/admin/produkte/reestr");
    revalidatePath("/admin/produkte");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("[reestrEurKursSpeichernAction]", err);
    return { ok: false, fehler: "Failed to save exchange rate" };
  }
}

/**
 * Speichert Inline-Änderungen an Einkaufspreis (EUR), Verkaufspreis, Währung,
 * Lagerbestand, Kategorie oder Lager-Notiz für eine Zeile im Finanz-Reestr.
 */
export async function reestrProduktFinanzenSpeichernAction(input: {
  id: string;
  name?: string;
  name_en?: string | null;
  einkaufspreis?: number | null;
  preis?: number;
  waehrung?: Waehrung;
  lagerbestand?: number;
  kategorie_id?: number | null;
  reestr_note?: string | null;
  verkauft?: boolean;
  reestr_status?: string | null;
  verkauft_am?: string | null;
}): Promise<ReestrActionResult> {
  const session = await requireAdminSession();
  if (!session) {
    return { ok: false, fehler: "Unauthorized" };
  }
  if (!UUID_RE.test(input.id)) {
    return { ok: false, fehler: "Invalid product ID" };
  }

  const patch: {
    name?: string;
    name_en?: string | null;
    einkaufspreis?: number | null;
    preis?: number;
    waehrung?: Waehrung;
    lagerbestand?: number;
    kategorie_id?: number | null;
    reestr_note?: string | null;
    verkauft?: boolean;
    reestr_status?: string | null;
    verkauft_am?: string | null;
  } = {};

  if (input.name !== undefined) {
    const cleanName = input.name.trim();
    if (cleanName.length < 1 || cleanName.length > 200) {
      return { ok: false, fehler: "Invalid product title" };
    }
    patch.name = cleanName;
  }

  if (input.name_en !== undefined) {
    patch.name_en = input.name_en ? input.name_en.trim().slice(0, 200) : null;
  }

  if (input.verkauft !== undefined) {
    patch.verkauft = Boolean(input.verkauft);
  }

  if (input.reestr_status !== undefined) {
    patch.reestr_status = input.reestr_status ? input.reestr_status.trim().slice(0, 60) : null;
  }

  if (input.verkauft_am !== undefined) {
    const trimmedDate = input.verkauft_am?.trim() ?? "";
    if (!trimmedDate) {
      patch.verkauft_am = null;
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      return { ok: false, fehler: "Invalid sale date (YYYY-MM-DD)" };
    } else {
      patch.verkauft_am = trimmedDate;
    }
  }

  if (input.einkaufspreis !== undefined) {
    if (input.einkaufspreis === null) {
      patch.einkaufspreis = null;
    } else if (!Number.isFinite(input.einkaufspreis) || input.einkaufspreis < 0 || input.einkaufspreis > 10_000_000) {
      return { ok: false, fehler: "Invalid purchase price (EUR)" };
    } else {
      patch.einkaufspreis = Math.round(input.einkaufspreis * 100) / 100;
    }
  }

  if (input.preis !== undefined) {
    if (!Number.isFinite(input.preis) || input.preis < 0 || input.preis > 1_000_000_000) {
      return { ok: false, fehler: "Invalid sale price" };
    }
    patch.preis = Math.round(input.preis * 100) / 100;
  }

  if (input.waehrung !== undefined) {
    if (!VALID_CURRENCIES.has(input.waehrung)) {
      return { ok: false, fehler: "Unsupported currency" };
    }
    patch.waehrung = input.waehrung;
  }

  if (input.lagerbestand !== undefined) {
    const qty = Math.floor(input.lagerbestand);
    if (!Number.isFinite(qty) || qty < 0 || qty > 100_000) {
      return { ok: false, fehler: "Invalid stock quantity" };
    }
    patch.lagerbestand = qty;
  }

  if (input.kategorie_id !== undefined) {
    if (input.kategorie_id === null) {
      patch.kategorie_id = null;
    } else if (!Number.isInteger(input.kategorie_id) || input.kategorie_id <= 0) {
      return { ok: false, fehler: "Invalid category" };
    } else {
      patch.kategorie_id = input.kategorie_id;
    }
  }

  if (input.reestr_note !== undefined) {
    patch.reestr_note = input.reestr_note ? input.reestr_note.slice(0, 200) : null;
  }

  try {
    const updated = await reestrProduktFinanzenAktualisieren(input.id, patch);
    if (!updated) {
      return { ok: false, fehler: "Product not found" };
    }
    await auditLog({
      actorType: "admin",
      actorId: session.user.id,
      actorEmail: session.user.email ?? undefined,
      action: "product.reestr_finance_update",
      resourceType: "product",
      resourceId: input.id,
      metadata: patch,
    });
    revalidatePath("/admin/produkte/inventory");
    revalidatePath("/admin/produkte/reestr");
    revalidatePath("/admin/produkte");
    revalidatePath(`/admin/produkte/${input.id}`);
    revalidatePublicCatalogCache();
    revalidatePath("/katalog");
    revalidatePath("/tg");
    return { ok: true };
  } catch (err) {
    console.error("[reestrProduktFinanzenSpeichernAction]", err);
    return { ok: false, fehler: "Failed to save changes" };
  }
}

/**
 * Erstellt direkt aus dem Excel-Kategorie-Dropdown eine neue Kategorie.
 */
export async function reestrKategorieAnlegenAction(
  name: string,
): Promise<{ ok: boolean; kategorie?: { id: number; name: string }; fehler?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, fehler: "Unauthorized" };
  const clean = name.trim();
  if (clean.length < 2 || clean.length > 100) {
    return { ok: false, fehler: "Category name must be between 2 and 100 characters" };
  }
  try {
    const kategorie = await reestrKategorieAnlegen(clean);
    revalidatePath("/admin/produkte");
    revalidatePath("/admin/produkte/inventory");
    revalidatePath("/admin/kategorien");
    return { ok: true, kategorie };
  } catch (err) {
    console.error("[reestrKategorieAnlegenAction]", err);
    return { ok: false, fehler: "Failed to create category" };
  }
}

/**
 * Saves personal table preferences (page size 10/30/50/100 and hidden columns).
 */
export async function reestrPrefsSpeichernAction(input: {
  pageSize?: ReestrPageSize;
  hiddenCols?: string[];
}): Promise<ReestrActionResult> {
  const session = await requireAdminSession();
  if (!session?.user?.id) return { ok: false, fehler: "Unauthorized" };
  try {
    await setOperatorPreferences(session.user.id, {
      ...(input.pageSize !== undefined ? { reestr_page_size: input.pageSize } : {}),
      ...(input.hiddenCols !== undefined ? { reestr_hidden_cols: input.hiddenCols } : {}),
    });
    return { ok: true };
  } catch (err) {
    console.error("[reestrPrefsSpeichernAction]", err);
    return { ok: false, fehler: "Failed to save preferences" };
  }
}
