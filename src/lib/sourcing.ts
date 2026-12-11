import { z } from "zod";
import type { Waehrung } from "@/lib/db/wechselkurse";

export const SOURCING_PLATFORMS = [
  "vinted", "willhaben", "instagram", "flohmarkt", "haendler", "privat", "sonst",
] as const;
export type SourcingPlatform = typeof SOURCING_PLATFORMS[number];

export const SOURCING_STATUSES = [
  "candidate", "researching", "waiting_for_seller", "buy_now", "rejected", "purchased", "received",
] as const;
export type SourcingStatus = typeof SOURCING_STATUSES[number];

const WAEHRUNGEN = ["KZT", "EUR", "USD", "RUB"] as const satisfies readonly Waehrung[];

export function detectSourcingPlatform(rawUrl: string): SourcingPlatform {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
    if (host === "vinted.at" || host.endsWith(".vinted.at") || host === "vinted.com" || host.endsWith(".vinted.com")) return "vinted";
    if (host === "willhaben.at" || host.endsWith(".willhaben.at")) return "willhaben";
    if (host === "instagram.com" || host.endsWith(".instagram.com")) return "instagram";
  } catch {
    return "sonst";
  }
  return "sonst";
}

const optionalMoney = z.preprocess(
  value => value === "" || value == null ? 0 : value,
  z.coerce.number().finite().nonnegative("Стоимость доставки не может быть отрицательной"),
);

export const SourcingCandidateSchema = z.object({
  source_url: z.string().trim().url("Укажите полную ссылку").max(1000),
  titel: z.string().trim().min(2, "Укажите название").max(200),
  source_platform: z.union([z.literal("auto"), z.enum(SOURCING_PLATFORMS)]).default("auto"),
  kategorie_id: z.preprocess(
    value => value === "" || value == null ? null : value,
    z.coerce.number().int().positive().nullable(),
  ),
  asking_price: z.coerce.number().finite().positive("Цена покупки должна быть больше нуля"),
  asking_currency: z.enum(WAEHRUNGEN),
  shipping_cost: optionalMoney,
  shipping_currency: z.union([z.literal(""), z.enum(WAEHRUNGEN)]),
  estimated_sale_price: z.coerce.number().finite().positive("Цена продажи должна быть больше нуля"),
  sale_currency: z.enum(WAEHRUNGEN),
  status: z.enum(SOURCING_STATUSES).default("candidate"),
  notizen: z.string().trim().max(2000).optional().default(""),
}).transform(data => ({
  ...data,
  source_platform: data.source_platform === "auto"
    ? detectSourcingPlatform(data.source_url)
    : data.source_platform,
  shipping_currency: data.shipping_currency || data.asking_currency,
}));

export type SourcingFormData = z.infer<typeof SourcingCandidateSchema>;

export function parseSourcingForm(formData: FormData) {
  return SourcingCandidateSchema.safeParse({
    source_url: formData.get("source_url"),
    titel: formData.get("titel"),
    source_platform: formData.get("source_platform") || "auto",
    kategorie_id: formData.get("kategorie_id"),
    asking_price: formData.get("asking_price"),
    asking_currency: formData.get("asking_currency"),
    shipping_cost: formData.get("shipping_cost"),
    shipping_currency: formData.get("shipping_currency") || "",
    estimated_sale_price: formData.get("estimated_sale_price"),
    sale_currency: formData.get("sale_currency"),
    status: formData.get("status") || "candidate",
    notizen: formData.get("notizen") || "",
  });
}

export interface SourcingMetricInput {
  asking_price: number;
  asking_rate_to_kzt: number;
  shipping_cost: number;
  shipping_rate_to_kzt: number;
  estimated_sale_price: number;
  sale_rate_to_kzt: number;
}

export interface SourcingMetrics {
  asking_kzt: number;
  shipping_kzt: number;
  total_cost_kzt: number;
  sale_kzt: number;
  profit_kzt: number;
  margin_percent: number;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

export function calculateSourcingMetrics(input: SourcingMetricInput): SourcingMetrics {
  const asking_kzt = round2(input.asking_price * input.asking_rate_to_kzt);
  const shipping_kzt = round2(input.shipping_cost * input.shipping_rate_to_kzt);
  const total_cost_kzt = round2(asking_kzt + shipping_kzt);
  const sale_kzt = round2(input.estimated_sale_price * input.sale_rate_to_kzt);
  const profit_kzt = round2(sale_kzt - total_cost_kzt);
  const margin_percent = sale_kzt === 0 ? 0 : Math.round((profit_kzt / sale_kzt) * 1000) / 10;
  return { asking_kzt, shipping_kzt, total_cost_kzt, sale_kzt, profit_kzt, margin_percent };
}
