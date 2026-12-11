"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/auth/config";
import {
  collectionErstellen,
  productOptionErstellen,
  productVariantAktualisieren,
  productVariantErstellen,
} from "@/lib/db/product-model";

export type ProductModelActionState = { ok?: boolean; fehler?: string };

const CollectionSchema = z.object({
  title: z.string().min(2).max(180),
  handle: z.string().min(2).max(100),
  beschreibung: z.string().max(500).optional(),
});

const OptionSchema = z.object({
  produkt_id: z.string().uuid(),
  title: z.string().min(2).max(120),
  handle: z.string().min(2).max(80),
  values: z.string().min(1),
});

const VariantSchema = z.object({
  produkt_id: z.string().uuid(),
  title: z.string().min(2).max(200),
  sku: z.string().max(120).optional(),
  preis: z.coerce.number().min(0).optional(),
  waehrung: z.enum(["", "KZT", "EUR", "USD", "RUB"]).default(""),
  inventory_quantity: z.coerce.number().int().min(0).default(0),
  option_values: z.string().optional(),
});

const VariantUpdateSchema = z.object({
  id: z.string().uuid(),
  preis: z.coerce.number().min(0).optional(),
  waehrung: z.enum(["", "KZT", "EUR", "USD", "RUB"]).default(""),
  inventory_quantity: z.coerce.number().int().min(0).default(0),
  aktiv: z.coerce.boolean().default(false),
  manage_inventory: z.coerce.boolean().default(false),
  allow_backorder: z.coerce.boolean().default(false),
});

export async function collectionErstellenAction(
  _prev: ProductModelActionState | null,
  formData: FormData,
): Promise<ProductModelActionState> {
  const session = await requireAdminSession();
  if (!session) return { fehler: "Нет прав" };
  const parsed = CollectionSchema.safeParse({
    title: formData.get("title"),
    handle: formData.get("handle"),
    beschreibung: formData.get("beschreibung") || undefined,
  });
  if (!parsed.success) return { fehler: parsed.error.issues[0]?.message ?? "Некорректный ввод" };
  try {
    await collectionErstellen(parsed.data);
    revalidatePath("/admin/produkte/modell");
    revalidatePath("/app/produkte/modell");
    return { ok: true };
  } catch (err) {
    console.error("[collection-create]", err);
    return { fehler: err instanceof Error && err.message.includes("duplicate") ? "Handle уже существует" : "Не удалось создать collection" };
  }
}

export async function productOptionErstellenAction(
  _prev: ProductModelActionState | null,
  formData: FormData,
): Promise<ProductModelActionState> {
  const session = await requireAdminSession();
  if (!session) return { fehler: "Нет прав" };
  const parsed = OptionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fehler: parsed.error.issues[0]?.message ?? "Некорректный ввод" };
  try {
    await productOptionErstellen({
      ...parsed.data,
      values: parsed.data.values.split(/[\n,]/).map(v => v.trim()).filter(Boolean),
    });
    revalidatePath("/admin/produkte/modell");
    revalidatePath(`/admin/produkte/${parsed.data.produkt_id}`);
    return { ok: true };
  } catch (err) {
    console.error("[product-option-create]", err);
    return { fehler: err instanceof Error && err.message.includes("duplicate") ? "Option уже существует" : "Не удалось создать option" };
  }
}

export async function productVariantErstellenAction(
  _prev: ProductModelActionState | null,
  formData: FormData,
): Promise<ProductModelActionState> {
  const session = await requireAdminSession();
  if (!session) return { fehler: "Нет прав" };
  const raw = Object.fromEntries(formData);
  const parsed = VariantSchema.safeParse({
    ...raw,
    sku: raw.sku || undefined,
    preis: raw.preis || undefined,
    option_values: raw.option_values || undefined,
  });
  if (!parsed.success) return { fehler: parsed.error.issues[0]?.message ?? "Некорректный ввод" };
  try {
    await productVariantErstellen({
      produkt_id: parsed.data.produkt_id,
      title: parsed.data.title,
      sku: parsed.data.sku,
      preis_cents: parsed.data.preis == null ? null : Math.round(parsed.data.preis * 100),
      waehrung: parsed.data.waehrung || null,
      inventory_quantity: parsed.data.inventory_quantity,
      option_values: parseOptionValues(parsed.data.option_values),
    });
    revalidatePath("/admin/produkte/modell");
    revalidatePath(`/admin/produkte/${parsed.data.produkt_id}`);
    return { ok: true };
  } catch (err) {
    console.error("[product-variant-create]", err);
    return { fehler: err instanceof Error && err.message.includes("duplicate") ? "SKU уже существует" : "Не удалось создать variant" };
  }
}

export async function productVariantAktualisierenAction(formData: FormData): Promise<void> {
  const session = await requireAdminSession();
  if (!session) throw new Error("Нет прав");
  const raw = Object.fromEntries(formData);
  const parsed = VariantUpdateSchema.safeParse({
    ...raw,
    preis: raw.preis || undefined,
    aktiv: formData.has("aktiv"),
    manage_inventory: formData.has("manage_inventory"),
    allow_backorder: formData.has("allow_backorder"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Некорректный ввод");
  await productVariantAktualisieren({
    id: parsed.data.id,
    preis_cents: parsed.data.preis == null ? null : Math.round(parsed.data.preis * 100),
    waehrung: parsed.data.waehrung || null,
    inventory_quantity: parsed.data.inventory_quantity,
    aktiv: parsed.data.aktiv,
    manage_inventory: parsed.data.manage_inventory,
    allow_backorder: parsed.data.allow_backorder,
  });
  revalidatePath("/admin/produkte/modell");
  revalidatePath("/app/produkte/modell");
}

function parseOptionValues(input?: string): Record<string, string> {
  if (!input) return {};
  const pairs = input.split(/[\n,]/).map(x => x.trim()).filter(Boolean);
  const out: Record<string, string> = {};
  for (const p of pairs) {
    const [key, ...rest] = p.split(":");
    const value = rest.join(":").trim();
    if (key?.trim() && value) out[key.trim()] = value;
  }
  return out;
}
