import type { Produkt } from "@/types/produkt";

export type ProductReadinessStatus =
  | "draft"
  | "ready_for_review"
  | "published"
  | "reserved"
  | "sold"
  | "archived";

export interface ProductReadiness {
  product_id: string;
  status: ProductReadinessStatus;
  score: number;
  components: {
    data: number;
    media: number;
    pricing: number;
    seo: number;
  };
  missing_required: string[];
  missing_profit: string[];
  critical: string[];
}

export interface ProductReadinessInput {
  id: string;
  name?: string | null;
  kategorie_id?: number | null;
  preis?: number | null;
  waehrung?: string | null;
  lagerbestand?: number | null;
  zustand?: string | null;
  kurzbeschreibung?: string | null;
  beschreibung?: string | null;
  aktiv?: boolean | null;
  b2c_mode?: "visible" | "teaser" | "hidden" | string | null;
  verkauft?: boolean | null;
  reserviert_bis?: string | Date | null;
  hauptbild_url?: string | null;
  bilder?: Array<{ url?: string | null } | null> | null;
  tax_exempt?: boolean | null;
  einkaufspreis?: number | null;
  seo_titel?: string | null;
  seo_beschreibung?: string | null;
  meta?: Record<string, unknown> | null;
}

const SUPPORTED_CURRENCIES = new Set(["KZT", "EUR", "USD", "RUB"]);
const SUPPORTED_VISIBILITY = new Set(["visible", "teaser", "hidden"]);
const DRAFT_NAME = "Новый товар (черновик)";

function hasText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function hasPositiveNumber(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function hasNonNegativeNumber(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function hasImage(product: ProductReadinessInput): boolean {
  if (hasText(product.hauptbild_url)) return true;
  return (product.bilder ?? []).some((bild) => hasText(bild?.url));
}

function imageCount(product: ProductReadinessInput): number {
  const urls = new Set<string>();
  if (hasText(product.hauptbild_url)) urls.add(String(product.hauptbild_url).trim());
  for (const bild of product.bilder ?? []) {
    if (hasText(bild?.url)) urls.add(String(bild?.url).trim());
  }
  return urls.size;
}

function isReserved(product: ProductReadinessInput, now: Date): boolean {
  if (!product.reserviert_bis || product.verkauft) return false;
  const until = product.reserviert_bis instanceof Date
    ? product.reserviert_bis
    : new Date(product.reserviert_bis);
  return Number.isFinite(until.getTime()) && until > now;
}

function metaRecord(product: ProductReadinessInput, key: string): Record<string, unknown> {
  const value = product.meta?.[key];
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function hasProfitMeta(product: ProductReadinessInput, key: string): boolean {
  const profit = metaRecord(product, "profit");
  const ops = metaRecord(product, "ops");
  return hasText(profit[key]) || hasText(ops[key]) || hasNonNegativeNumber(profit[key]) || hasNonNegativeNumber(ops[key]);
}

function missingMinimumFields(product: ProductReadinessInput): string[] {
  const missing: string[] = [];
  if (!hasText(product.name) || product.name?.trim() === DRAFT_NAME) missing.push("name");
  if (!product.kategorie_id) missing.push("kategorie_id");
  if (!hasPositiveNumber(product.preis)) missing.push("preis");
  if (!hasText(product.waehrung) || !SUPPORTED_CURRENCIES.has(String(product.waehrung))) missing.push("waehrung");
  if (typeof product.lagerbestand !== "number" || product.lagerbestand < 0) missing.push("lagerbestand");
  if (!hasText(product.zustand)) missing.push("zustand");
  if (!hasImage(product)) missing.push("bild");
  if (!hasText(product.kurzbeschreibung) && !hasText(product.beschreibung)) missing.push("beschreibung");
  if (!hasText(product.b2c_mode) || !SUPPORTED_VISIBILITY.has(String(product.b2c_mode))) missing.push("b2c_mode");
  if (typeof product.tax_exempt !== "boolean") missing.push("tax_exempt");
  return missing;
}

function missingProfitFields(product: ProductReadinessInput): string[] {
  const missing: string[] = [];
  if (!hasNonNegativeNumber(product.einkaufspreis)) missing.push("einkaufspreis");
  if (!hasProfitMeta(product, "source") && !hasProfitMeta(product, "sourcing_candidate_id")) missing.push("source");
  if (!hasProfitMeta(product, "acquisition_date")) missing.push("acquisition_date");
  if (!hasProfitMeta(product, "acquisition_cost")) missing.push("acquisition_cost");
  if (!hasProfitMeta(product, "target_margin")) missing.push("target_margin");
  if (!hasProfitMeta(product, "minimum_price")) missing.push("minimum_price");
  if (!hasProfitMeta(product, "pricing_rationale")) missing.push("pricing_rationale");
  return missing;
}

function componentScore(total: number, missing: number): number {
  if (total <= 0) return 100;
  return Math.max(0, Math.round(((total - missing) / total) * 100));
}

function deriveStatus(
  product: ProductReadinessInput,
  missingRequired: string[],
  now: Date,
): ProductReadinessStatus {
  if (product.verkauft) return "sold";
  if (isReserved(product, now)) return "reserved";
  if (product.aktiv && product.b2c_mode === "visible") return "published";
  if (missingRequired.length === 0) return "ready_for_review";
  if (!product.aktiv && product.b2c_mode !== "hidden") return "archived";
  return "draft";
}

function criticalIssues(product: ProductReadinessInput, missingRequired: string[]): string[] {
  const critical = [...missingRequired];
  if (
    hasNonNegativeNumber(product.einkaufspreis) &&
    hasPositiveNumber(product.preis) &&
    Number(product.einkaufspreis) > Number(product.preis)
  ) {
    critical.push("negative_margin");
  }
  return critical;
}

export function calculateProductReadiness(
  product: ProductReadinessInput | Produkt,
  options: { now?: Date } = {},
): ProductReadiness {
  const now = options.now ?? new Date();
  const missingRequired = missingMinimumFields(product);
  const missingProfit = missingProfitFields(product);
  const critical = criticalIssues(product, missingRequired);

  const dataFields = ["name", "kategorie_id", "zustand", "beschreibung", "tax_exempt"];
  const missingData = missingRequired.filter((field) => dataFields.includes(field)).length;
  const media = imageCount(product);
  const pricingFields = ["preis", "waehrung", "lagerbestand", "b2c_mode", ...missingProfit];
  const missingPricing = missingRequired.filter((field) => ["preis", "waehrung", "lagerbestand", "b2c_mode"].includes(field)).length + missingProfit.length;
  const seoMissing = Number(!hasText(product.seo_titel)) + Number(!hasText(product.seo_beschreibung));

  const components = {
    data: componentScore(dataFields.length, missingData),
    media: media >= 3 ? 100 : media === 2 ? 70 : media === 1 ? 45 : 0,
    pricing: componentScore(pricingFields.length, missingPricing),
    seo: componentScore(2, seoMissing),
  };

  const score = Math.round(
    components.data * 0.35 +
    components.media * 0.25 +
    components.pricing * 0.30 +
    components.seo * 0.10,
  );

  return {
    product_id: product.id,
    status: deriveStatus(product, missingRequired, now),
    score,
    components,
    missing_required: missingRequired,
    missing_profit: missingProfit,
    critical,
  };
}
