// ---------------------------------------------------------------------------
// Finanz-/Excel-Rechner für Galerie der Zeit (Реестр товаров, сводка, ROI)
//
// Alle Formeln sind dynamisch an den EUR/KZT-Wechselkurs gekoppelt (analog
// Zelle B4 im Excel-Report):
//   - Einkaufspreis (Закупка) ist immer in EUR (€).
//   - Verkaufspreis (Цена продажи) kann in KZT, EUR, USD oder RUB vorliegen.
//   - Gewinn (Прибыль) = Verkauf − Einkauf (in EUR & KZT).
//   - Bruttomarge (Маржа %) = Gewinn ÷ Verkauf.
//   - ROI (%) = Gewinn ÷ Einkauf (∞ wenn Einkauf = 0 und Verkauf > 0).
//   - Anteil am Gewinn (Доля в прибыли %) = Zeilen-Gewinn ÷ Gesamt-Gewinn.
// ---------------------------------------------------------------------------

import type { Waehrung, Wechselkurs } from "@/lib/db/wechselkurse";

export type ReestrScope = "verkauft" | "alle" | "bestand";
export type ReestrPeriod = "all" | "7d" | "30d" | "month";

export interface ReestrProduktRaw {
  id: string;
  name: string;
  name_en: string | null;
  slug: string;
  artikel_code: string | null;
  kategorie_id: number | null;
  kategorie_name: string | null;
  einkaufspreis: number | null;
  preis: number;
  waehrung: string;
  lagerbestand: number;
  verkauft: boolean;
  aktiv: boolean;
  reserviert: boolean;
  hauptbild_url: string | null;
  versandstandort: string | null;
  reestr_note: string | null;
  /** Optionaler benutzerdefinierter Status-Wert in der «Продано»-Spalte (z.B. "yes", "no", "резерв", …) */
  reestr_status?: string | null;
  erstellt_am: string;
  aktualisiert_am?: string;
  /** Verkaufsdatum (ISO YYYY-MM-DD aus meta.verkauft_am oder Bestellung) */
  verkauft_am?: string | null;
}

/**
 * Prüft, ob ein Produkt in den gewählten Zeitraum fällt (Referenz: aktualisiert_am ?? erstellt_am).
 */
export function matchesReestrPeriod(
  p: Pick<ReestrProduktRaw, "erstellt_am" | "aktualisiert_am">,
  period: ReestrPeriod,
  now: Date = new Date(),
): boolean {
  if (period === "all") return true;
  const raw = p.aktualisiert_am ?? p.erstellt_am;
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return false;

  if (period === "7d") {
    return ts >= now.getTime() - 7 * 24 * 60 * 60 * 1000;
  }
  if (period === "30d") {
    return ts >= now.getTime() - 30 * 24 * 60 * 60 * 1000;
  }
  // "month": aktueller Kalendermonat (UTC/Lokal)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return ts >= monthStart;
}

export interface ReestrRow {
  index: number;
  produkt: ReestrProduktRaw;
  /** Einkauf in EUR (0 wenn nicht gepflegt) */
  purchaseEur: number;
  /** Ob ein Einkaufspreis explizit gesetzt ist (auch 0) */
  hasPurchasePrice: boolean;
  /** Einkauf in KZT (= purchaseEur * eurToKzt) */
  purchaseKzt: number;
  /** Originaler Verkaufspreis */
  saleOriginal: number;
  /** Originale Verkaufswährung */
  saleCurrency: Waehrung;
  /** Verkauf umgerechnet in EUR */
  saleEur: number;
  /** Verkauf umgerechnet in KZT */
  saleKzt: number;
  /** Nettogewinn in EUR */
  profitEur: number;
  /** Nettogewinn in KZT */
  profitKzt: number;
  /** Anteil am Gesamtgewinn (0..1, kann negativ sein bei Verlust) */
  profitShare: number;
  /** Bruttomarge = profitEur / saleEur (null wenn saleEur <= 0) */
  margin: number | null;
  /** ROI = profitEur / purchaseEur (Infinity wenn purchaseEur === 0 && saleEur > 0, null wenn keine Daten) */
  roi: number | null;
  /** Gewinn pro 1 € Einkauf (= roi wenn endlich, sonst null) */
  profitPerEur: number | null;
  /** Status label */
  statusLabel: "Sold" | "Reserved" | "In Stock" | "Draft";
  /** Standort / Hinweis für Lageransicht */
  locationLabel: string;
}

export interface ReestrTotals {
  count: number;
  soldCount: number;
  inStockCount: number;
  totalUnits: number;
  purchaseEur: number;
  purchaseKzt: number;
  saleEur: number;
  saleKzt: number;
  profitEur: number;
  profitKzt: number;
  margin: number | null;
  roi: number | null;
  profitPerEur: number | null;
  /** Native Verkaufssummen pro Währung (z.B. { KZT: 1387000, EUR: 900 }) */
  nativeRevenue: Partial<Record<Waehrung, number>>;
  /** Anzahl Positionen mit gesetztem Einkaufspreis */
  withPurchasePriceCount: number;
  /** Ob jede Position mit Verkaufspreis profitabel ist */
  allProfitable: boolean;
}

export interface CategorySummaryRow {
  kategorie: string;
  count: number;
  purchaseEur: number;
  purchaseKzt: number;
  saleEur: number;
  saleKzt: number;
  profitEur: number;
  profitKzt: number;
  profitShare: number;
  margin: number | null;
  roi: number | null;
}

export interface ReestrCalculationResult {
  eurToKzt: number;
  rows: ReestrRow[];
  totals: ReestrTotals;
  categories: CategorySummaryRow[];
  /** Nach Gewinn absteigend sortiertes Ranking */
  ranking: Array<ReestrRow & { rank: number }>;
}

const VALID_CURRENCIES = new Set<Waehrung>(["KZT", "EUR", "USD", "RUB"]);

function normalizeCurrency(raw: string | null | undefined): Waehrung {
  const upper = (raw ?? "USD").trim().toUpperCase() as Waehrung;
  return VALID_CURRENCIES.has(upper) ? upper : "USD";
}

function getRateToKzt(
  currency: Waehrung,
  eurToKzt: number,
  kurse?: Wechselkurs[],
): number {
  if (currency === "KZT") return 1;
  if (currency === "EUR") return eurToKzt;
  const found = kurse?.find((k) => k.waehrung === currency);
  if (found && Number.isFinite(found.rate_to_kzt) && found.rate_to_kzt > 0) {
    return found.rate_to_kzt;
  }
  if (currency === "USD") return 500;
  if (currency === "RUB") return 5.5;
  return 1;
}

export function deriveStatusLabel(p: Pick<ReestrProduktRaw, "verkauft" | "reserviert" | "aktiv" | "lagerbestand">): ReestrRow["statusLabel"] {
  if (p.verkauft) return "Sold";
  if (p.reserviert) return "Reserved";
  if (p.aktiv && p.lagerbestand > 0) return "In Stock";
  return "Draft";
}

export function deriveLocationLabel(p: Pick<ReestrProduktRaw, "versandstandort" | "reestr_note">): string {
  if (p.reestr_note?.trim()) return p.reestr_note.trim();
  const loc = (p.versandstandort ?? "").trim().toLowerCase();
  if (loc === "almaty" || loc === "алматы" || loc === "kz") return "Almaty · Gallery";
  if (loc === "austria" || loc === "wien" || loc === "vienna" || loc === "at" || loc === "европа") return "Vienna / Europe";
  if (p.versandstandort?.trim()) return p.versandstandort.trim();
  return "Gallery / Warehouse";
}

/**
 * Berechnet alle Tabellenzeilen, Summen, Kategorie-Analysen und das Ranking
 * dynamisch auf Basis des aktuellen EUR/KZT-Kurses.
 */
export function calculateReestr(
  produkte: ReestrProduktRaw[],
  eurToKztInput: number,
  kurse?: Wechselkurs[],
): ReestrCalculationResult {
  const eurToKzt = Number.isFinite(eurToKztInput) && eurToKztInput > 0 ? eurToKztInput : 502.74;

  // 1. Rohwerte pro Zeile berechnen (ohne profitShare, da dafür Gesamtgewinn nötig ist)
  const nativeRevenue: Partial<Record<Waehrung, number>> = {};
  let totalPurchaseEur = 0;
  let totalPurchaseKzt = 0;
  let totalSaleEur = 0;
  let totalSaleKzt = 0;
  let totalProfitEur = 0;
  let totalProfitKzt = 0;
  let soldCount = 0;
  let inStockCount = 0;
  let totalUnits = 0;
  let withPurchasePriceCount = 0;
  let allProfitable = true;

  const baseRows = produkte.map((p, idx) => {
    const hasPurchasePrice = p.einkaufspreis !== null && p.einkaufspreis !== undefined && Number.isFinite(Number(p.einkaufspreis));
    const purchaseEur = hasPurchasePrice ? Number(p.einkaufspreis) : 0;
    const purchaseKzt = purchaseEur * eurToKzt;

    const saleCurrency = normalizeCurrency(p.waehrung);
    const saleOriginal = Number.isFinite(Number(p.preis)) ? Number(p.preis) : 0;

    let saleEur: number;
    let saleKzt: number;
    if (saleCurrency === "EUR") {
      saleEur = saleOriginal;
      saleKzt = saleOriginal * eurToKzt;
    } else if (saleCurrency === "KZT") {
      saleKzt = saleOriginal;
      saleEur = saleOriginal / eurToKzt;
    } else {
      const cRate = getRateToKzt(saleCurrency, eurToKzt, kurse);
      saleKzt = saleOriginal * cRate;
      saleEur = saleKzt / eurToKzt;
    }

    const profitEur = saleEur - purchaseEur;
    const profitKzt = saleKzt - purchaseKzt;
    const margin = saleEur > 0 ? profitEur / saleEur : null;
    const roi = purchaseEur > 0
      ? profitEur / purchaseEur
      : saleEur > 0
        ? Number.POSITIVE_INFINITY
        : null;
    const profitPerEur = purchaseEur > 0 ? profitEur / purchaseEur : null;

    if (hasPurchasePrice) withPurchasePriceCount += 1;
    if (saleOriginal > 0) {
      nativeRevenue[saleCurrency] = (nativeRevenue[saleCurrency] ?? 0) + saleOriginal;
    }
    if (saleEur > 0 && profitEur <= 0) allProfitable = false;

    if (p.verkauft) soldCount += 1;
    else inStockCount += 1;
    totalUnits += Math.max(0, Number(p.lagerbestand) || 0);

    totalPurchaseEur += purchaseEur;
    totalPurchaseKzt += purchaseKzt;
    totalSaleEur += saleEur;
    totalSaleKzt += saleKzt;
    totalProfitEur += profitEur;
    totalProfitKzt += profitKzt;

    return {
      index: idx + 1,
      produkt: p,
      purchaseEur,
      hasPurchasePrice,
      purchaseKzt,
      saleOriginal,
      saleCurrency,
      saleEur,
      saleKzt,
      profitEur,
      profitKzt,
      profitShare: 0,
      margin,
      roi,
      profitPerEur,
      statusLabel: deriveStatusLabel(p),
      locationLabel: deriveLocationLabel(p),
    } satisfies ReestrRow;
  });

  // 2. Gewinnanteile berechnen
  const rows: ReestrRow[] = baseRows.map((row) => ({
    ...row,
    profitShare: totalProfitEur !== 0 ? row.profitEur / totalProfitEur : 0,
  }));

  const totals: ReestrTotals = {
    count: rows.length,
    soldCount,
    inStockCount,
    totalUnits,
    purchaseEur: totalPurchaseEur,
    purchaseKzt: totalPurchaseKzt,
    saleEur: totalSaleEur,
    saleKzt: totalSaleKzt,
    profitEur: totalProfitEur,
    profitKzt: totalProfitKzt,
    margin: totalSaleEur > 0 ? totalProfitEur / totalSaleEur : null,
    roi: totalPurchaseEur > 0 ? totalProfitEur / totalPurchaseEur : null,
    profitPerEur: totalPurchaseEur > 0 ? totalProfitEur / totalPurchaseEur : null,
    nativeRevenue,
    withPurchasePriceCount,
    allProfitable: rows.length > 0 && allProfitable,
  };

  // 3. Kategorie-Analyse aggregieren
  const catMap = new Map<string, {
    count: number;
    purchaseEur: number;
    purchaseKzt: number;
    saleEur: number;
    saleKzt: number;
    profitEur: number;
    profitKzt: number;
  }>();

  for (const row of rows) {
    const key = row.produkt.kategorie_name?.trim() || "Uncategorized";
    const acc = catMap.get(key) ?? {
      count: 0,
      purchaseEur: 0,
      purchaseKzt: 0,
      saleEur: 0,
      saleKzt: 0,
      profitEur: 0,
      profitKzt: 0,
    };
    acc.count += 1;
    acc.purchaseEur += row.purchaseEur;
    acc.purchaseKzt += row.purchaseKzt;
    acc.saleEur += row.saleEur;
    acc.saleKzt += row.saleKzt;
    acc.profitEur += row.profitEur;
    acc.profitKzt += row.profitKzt;
    catMap.set(key, acc);
  }

  const categories: CategorySummaryRow[] = Array.from(catMap.entries())
    .map(([kategorie, acc]) => ({
      kategorie,
      count: acc.count,
      purchaseEur: acc.purchaseEur,
      purchaseKzt: acc.purchaseKzt,
      saleEur: acc.saleEur,
      saleKzt: acc.saleKzt,
      profitEur: acc.profitEur,
      profitKzt: acc.profitKzt,
      profitShare: totalProfitEur !== 0 ? acc.profitEur / totalProfitEur : 0,
      margin: acc.saleEur > 0 ? acc.profitEur / acc.saleEur : null,
      roi: acc.purchaseEur > 0 ? acc.profitEur / acc.purchaseEur : null,
    }))
    .sort((a, b) => b.profitEur - a.profitEur);

  // 4. Ranking nach Nettogewinn absteigend
  const ranking = [...rows]
    .sort((a, b) => b.profitEur - a.profitEur)
    .map((row, idx) => ({
      ...row,
      rank: idx + 1,
    }));

  return {
    eurToKzt,
    rows,
    totals,
    categories,
    ranking,
  };
}

/**
 * Formatiert eine native Umsatzaufschlüsselung wie im Excel-Report:
 * z.B. "Нативно: 1 387 000 ₸ + 900 €"
 */
export function formatNativeRevenue(nativeRevenue: Partial<Record<Waehrung, number>>): string {
  const parts: string[] = [];
  const order: Waehrung[] = ["USD", "EUR", "KZT", "RUB"];
  const symbols: Record<Waehrung, string> = { KZT: "₸", EUR: "€", USD: "$", RUB: "₽" };
  for (const curr of order) {
    const val = nativeRevenue[curr];
    if (val && val > 0) {
      const formatted = val.toLocaleString("en-US", {
        minimumFractionDigits: curr === "KZT" ? 0 : val % 1 === 0 ? 0 : 2,
        maximumFractionDigits: curr === "KZT" ? 0 : 2,
      });
      parts.push(curr === "USD" ? `$${formatted}` : `${formatted} ${symbols[curr]}`);
    }
  }
  return parts.length > 0 ? `Native: ${parts.join(" + ")}` : "No sales data";
}

/**
 * Baut einen Excel-kompatiblen CSV-String (mit UTF-8 BOM und Semikolon/Komma)
 * für den direkten Export aus dem Admin-Reestr.
 */
export function buildReestrCsv(result: ReestrCalculationResult): string {
  const esc = (v: string | number | null | undefined): string => {
    const s = v === null || v === undefined ? "" : String(v);
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const num = (v: number | null | undefined, digits = 2): string => {
    if (v === null || v === undefined) return "";
    if (!Number.isFinite(v)) return "∞ (0 €)";
    return v.toFixed(digits);
  };
  const pct = (v: number | null | undefined): string => {
    if (v === null || v === undefined) return "-";
    if (!Number.isFinite(v)) return "∞ (0 €)";
    return `${(v * 100).toFixed(1)}%`;
  };

  const lines: string[] = [];
  lines.push(`GALERIE DER ZEIT — INVENTORY & FINANCIAL LEDGER (${result.totals.count} ITEMS)`);
  lines.push(`Exchange rate (1 EUR = KZT),${result.eurToKzt}`);
  lines.push("");
  lines.push([
    "#",
    "Article Code",
    "Product",
    "Product (EN)",
    "Category",
    "Purchase (EUR)",
    "Purchase (KZT)",
    "Sale Price (orig.)",
    "Sale Currency",
    "Sale (EUR)",
    "Sale (KZT)",
    "Profit (EUR)",
    "Profit (KZT)",
    "Profit Share (%)",
    "Margin (%)",
    "ROI (%)",
    "Profit per 1 EUR",
    "Status",
    "Date Added",
    "Date Sold",
    "Qty",
    "Location",
  ].map(esc).join(","));

  lines.push([
    "",
    "",
    `TOTAL (${result.totals.count} ITEMS)`,
    "",
    "",
    num(result.totals.purchaseEur, 2),
    num(result.totals.purchaseKzt, 2),
    "",
    "",
    num(result.totals.saleEur, 2),
    num(result.totals.saleKzt, 2),
    num(result.totals.profitEur, 2),
    num(result.totals.profitKzt, 2),
    "100.0%",
    pct(result.totals.margin),
    pct(result.totals.roi),
    num(result.totals.profitPerEur, 2),
    "",
    "",
    "",
    result.totals.totalUnits,
    "",
  ].map(esc).join(","));

  const shortDate = (iso: string | null | undefined): string => {
    if (!iso) return "";
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    if (m) return `${m[3]}.${m[2]}.${m[1]}`;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US");
  };

  for (const row of result.rows) {
    lines.push([
      row.index,
      row.produkt.artikel_code ?? "",
      row.produkt.name,
      row.produkt.name_en ?? "",
      row.produkt.kategorie_name ?? "Uncategorized",
      num(row.purchaseEur, 2),
      num(row.purchaseKzt, 2),
      num(row.saleOriginal, row.saleCurrency === "KZT" ? 0 : 2),
      row.saleCurrency,
      num(row.saleEur, 2),
      num(row.saleKzt, 2),
      num(row.profitEur, 2),
      num(row.profitKzt, 2),
      pct(row.profitShare),
      pct(row.margin),
      pct(row.roi),
      row.profitPerEur !== null ? num(row.profitPerEur, 2) : "—",
      row.statusLabel,
      shortDate(row.produkt.erstellt_am),
      shortDate(row.produkt.verkauft_am),
      row.produkt.lagerbestand,
      row.locationLabel,
    ].map(esc).join(","));
  }

  return "\uFEFF" + lines.join("\r\n");
}
