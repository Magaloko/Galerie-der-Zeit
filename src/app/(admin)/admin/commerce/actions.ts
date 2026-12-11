"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/auth/config";
import {
  commerceFoundationSeed,
  deliveryProfileErstellen,
  priceListErstellen,
  promotionCampaignErstellen,
  salesChannelErstellen,
  shippingOptionErstellen,
  variantPriceListPreisUpsert,
} from "@/lib/db/medusa-commerce";

export type CommerceActionState = { ok?: boolean; fehler?: string; message?: string };

const SalesChannelSchema = z.object({
  name: z.string().min(2).max(160),
  handle: z.string().min(2).max(80),
  beschreibung: z.string().max(500).optional(),
});

const PriceListSchema = z.object({
  name: z.string().min(2).max(160),
  handle: z.string().min(2).max(80),
  typ: z.enum(["sale", "override", "b2b", "campaign"]),
  waehrung: z.enum(["KZT", "EUR", "USD", "RUB"]),
  customer_group: z.string().max(40).optional(),
  sales_channel_id: z.string().uuid().optional(),
  beschreibung: z.string().max(500).optional(),
});

const ShippingSchema = z.object({
  name: z.string().min(2).max(160),
  handle: z.string().min(2).max(80),
  preis: z.coerce.number().min(0),
  waehrung: z.enum(["KZT", "EUR", "USD", "RUB"]),
  land: z.string().max(2).optional(),
  provider: z.string().max(80).optional(),
  fulfillment_provider: z.string().max(80).optional(),
  service_level: z.string().max(80).optional(),
  requires_tracking: z.coerce.boolean().optional(),
  delivery_profile_id: z.string().uuid().optional(),
  sales_channel_id: z.string().uuid().optional(),
  beschreibung: z.string().max(500).optional(),
});

const DeliveryProfileSchema = z.object({
  name: z.string().min(2).max(160),
  handle: z.string().min(2).max(80),
  typ: z.enum(["shipping", "pickup", "digital", "custom"]),
  provider: z.string().max(80).optional(),
  beschreibung: z.string().max(500).optional(),
});

const CampaignSchema = z.object({
  name: z.string().min(2).max(160),
  handle: z.string().min(2).max(80),
  beschreibung: z.string().max(500).optional(),
  budget: z.coerce.number().min(0).optional(),
  waehrung: z.enum(["KZT", "EUR", "USD", "RUB"]),
});

const VariantPriceSchema = z.object({
  price_list_id: z.string().uuid(),
  variant_id: z.string().uuid(),
  amount: z.coerce.number().min(0),
  min_quantity: z.coerce.number().int().positive().optional(),
  max_quantity: z.coerce.number().int().positive().optional(),
});

export async function commerceFoundationSeedAction(
  _prev: CommerceActionState | null,
  _formData: FormData,
): Promise<CommerceActionState> {
  const session = await requireAdminSession();
  if (!session) return { fehler: "Нет прав" };
  try {
    const result = await commerceFoundationSeed();
    revalidatePath("/admin/commerce");
    revalidatePath("/app/commerce");
    return { ok: true, message: `${result.inserted} erstellt · ${result.updated} aktualisiert` };
  } catch (err) {
    console.error("[commerce-foundation-seed]", err);
    return { fehler: "Foundation Seed konnte nicht ausgeführt werden" };
  }
}

export async function salesChannelErstellenAction(
  _prev: CommerceActionState | null,
  formData: FormData,
): Promise<CommerceActionState> {
  const session = await requireAdminSession();
  if (!session) return { fehler: "Нет прав" };
  const parsed = SalesChannelSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fehler: parsed.error.issues[0]?.message ?? "Некорректный ввод" };
  try {
    await salesChannelErstellen(parsed.data);
    revalidatePath("/admin/commerce");
    revalidatePath("/app/commerce");
    return { ok: true };
  } catch (err) {
    console.error("[sales-channel-create]", err);
    return { fehler: err instanceof Error && err.message.includes("duplicate") ? "Handle уже существует" : "Не удалось создать канал" };
  }
}

export async function priceListErstellenAction(
  _prev: CommerceActionState | null,
  formData: FormData,
): Promise<CommerceActionState> {
  const session = await requireAdminSession();
  if (!session) return { fehler: "Нет прав" };
  const raw = Object.fromEntries(formData);
  const parsed = PriceListSchema.safeParse({
    ...raw,
    customer_group: raw.customer_group || undefined,
    sales_channel_id: raw.sales_channel_id || undefined,
    beschreibung: raw.beschreibung || undefined,
  });
  if (!parsed.success) return { fehler: parsed.error.issues[0]?.message ?? "Некорректный ввод" };
  try {
    await priceListErstellen(parsed.data);
    revalidatePath("/admin/commerce");
    revalidatePath("/app/commerce");
    return { ok: true };
  } catch (err) {
    console.error("[price-list-create]", err);
    return { fehler: err instanceof Error && err.message.includes("duplicate") ? "Handle уже существует" : "Не удалось создать price list" };
  }
}

export async function promotionCampaignErstellenAction(
  _prev: CommerceActionState | null,
  formData: FormData,
): Promise<CommerceActionState> {
  const session = await requireAdminSession();
  if (!session) return { fehler: "Нет прав" };
  const raw = Object.fromEntries(formData);
  const parsed = CampaignSchema.safeParse({
    ...raw,
    beschreibung: raw.beschreibung || undefined,
    budget: raw.budget || undefined,
  });
  if (!parsed.success) return { fehler: parsed.error.issues[0]?.message ?? "Некорректный ввод" };
  try {
    await promotionCampaignErstellen({
      ...parsed.data,
      budget_cents: parsed.data.budget == null ? null : Math.round(parsed.data.budget * 100),
    });
    revalidatePath("/admin/commerce");
    revalidatePath("/app/commerce");
    revalidatePath("/admin/coupons");
    return { ok: true };
  } catch (err) {
    console.error("[promotion-campaign-create]", err);
    return { fehler: err instanceof Error && err.message.includes("duplicate") ? "Handle уже существует" : "Не удалось создать campaign" };
  }
}

export async function deliveryProfileErstellenAction(
  _prev: CommerceActionState | null,
  formData: FormData,
): Promise<CommerceActionState> {
  const session = await requireAdminSession();
  if (!session) return { fehler: "Нет прав" };
  const raw = Object.fromEntries(formData);
  const parsed = DeliveryProfileSchema.safeParse({
    ...raw,
    provider: raw.provider || undefined,
    beschreibung: raw.beschreibung || undefined,
  });
  if (!parsed.success) return { fehler: parsed.error.issues[0]?.message ?? "Некорректный ввод" };
  try {
    await deliveryProfileErstellen(parsed.data);
    revalidatePath("/admin/commerce");
    revalidatePath("/app/commerce");
    return { ok: true };
  } catch (err) {
    console.error("[delivery-profile-create]", err);
    return { fehler: err instanceof Error && err.message.includes("duplicate") ? "Handle уже существует" : "Не удалось создать delivery profile" };
  }
}

export async function shippingOptionErstellenAction(
  _prev: CommerceActionState | null,
  formData: FormData,
): Promise<CommerceActionState> {
  const session = await requireAdminSession();
  if (!session) return { fehler: "Нет прав" };
  const raw = Object.fromEntries(formData);
  const parsed = ShippingSchema.safeParse({
    ...raw,
    land: raw.land || undefined,
    provider: raw.provider || undefined,
    fulfillment_provider: raw.fulfillment_provider || undefined,
    service_level: raw.service_level || undefined,
    requires_tracking: raw.requires_tracking === "on" || raw.requires_tracking === "true",
    delivery_profile_id: raw.delivery_profile_id || undefined,
    sales_channel_id: raw.sales_channel_id || undefined,
    beschreibung: raw.beschreibung || undefined,
  });
  if (!parsed.success) return { fehler: parsed.error.issues[0]?.message ?? "Некорректный ввод" };
  try {
    await shippingOptionErstellen({
      ...parsed.data,
      preis_cents: Math.round(parsed.data.preis * 100),
    });
    revalidatePath("/admin/commerce");
    revalidatePath("/app/commerce");
    return { ok: true };
  } catch (err) {
    console.error("[shipping-option-create]", err);
    return { fehler: err instanceof Error && err.message.includes("duplicate") ? "Handle уже существует" : "Не удалось создать shipping option" };
  }
}

export async function variantPriceListPreisUpsertAction(
  _prev: CommerceActionState | null,
  formData: FormData,
): Promise<CommerceActionState> {
  const session = await requireAdminSession();
  if (!session) return { fehler: "Нет прав" };
  const raw = Object.fromEntries(formData);
  const parsed = VariantPriceSchema.safeParse({
    ...raw,
    min_quantity: raw.min_quantity || undefined,
    max_quantity: raw.max_quantity || undefined,
  });
  if (!parsed.success) return { fehler: parsed.error.issues[0]?.message ?? "Некорректный ввод" };
  try {
    await variantPriceListPreisUpsert({
      price_list_id: parsed.data.price_list_id,
      variant_id: parsed.data.variant_id,
      amount_cents: Math.round(parsed.data.amount * 100),
      min_quantity: parsed.data.min_quantity ?? null,
      max_quantity: parsed.data.max_quantity ?? null,
    });
    revalidatePath("/admin/commerce");
    revalidatePath("/app/commerce");
    return { ok: true };
  } catch (err) {
    console.error("[variant-price-upsert]", err);
    return { fehler: "Variant price konnte nicht gespeichert werden" };
  }
}
