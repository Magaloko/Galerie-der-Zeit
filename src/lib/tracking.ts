import { z } from "zod";

export const TRACKING_EVENT_NAMES = [
  "product_viewed",
  "product_contact_clicked",
  "product_favorited",
  "cart_item_added",
  "checkout_started",
  "checkout_completed",
  "checkout_failed",
  "lead_submitted",
  "newsletter_subscribed",
  "search_performed",
  "category_viewed",
  "affiliate_click_received",
  "order_paid",
  "order_fulfilled",
] as const;

export type TrackingEventName = (typeof TRACKING_EVENT_NAMES)[number];
export type TrackingChannel = "shop" | "telegram" | "admin" | "affiliate";
export type TrackingCurrency = "KZT" | "EUR" | "USD" | "RUB";

const uuidSchema = z.string().uuid();
const textSchema = z.string().trim().min(1).max(200);
const currencySchema = z.enum(["KZT", "EUR", "USD", "RUB"]);
const channelSchema = z.enum(["shop", "telegram", "admin", "affiliate"]);

const payloadSchema = z.object({
  product_id: z.string().uuid().optional(),
  category_id: z.number().int().positive().optional(),
  order_id: uuidSchema.optional(),
  value: z.number().finite().nonnegative().optional(),
  currency: currencySchema.optional(),
  channel: channelSchema.optional(),
  source: textSchema.optional(),
  utm_source: textSchema.optional(),
  utm_medium: textSchema.optional(),
  utm_campaign: textSchema.optional(),
  referral_code: textSchema.optional(),
  session_id: textSchema.optional(),
}).partial().strip();

export type TrackingPayload = z.infer<typeof payloadSchema>;

export const trackingEventSchema = z.object({
  typ: z.enum(TRACKING_EVENT_NAMES),
  daten: payloadSchema.optional(),
});

export interface TrackingEventInput {
  typ: unknown;
  daten?: unknown;
}

export function sanitizeTrackingPayload(input: unknown): TrackingPayload {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const raw = input as Record<string, unknown>;
  const sanitized: TrackingPayload = {};

  const setText = (key: "source" | "utm_source" | "utm_medium" | "utm_campaign" | "referral_code" | "session_id") => {
    const value = raw[key];
    if (typeof value !== "string") return;
    const trimmed = value.trim();
    if (trimmed.length >= 1 && trimmed.length <= 200) sanitized[key] = trimmed;
  };

  for (const key of ["product_id", "order_id"] as const) {
    const value = raw[key];
    if (typeof value === "string" && uuidSchema.safeParse(value.trim()).success) {
      sanitized[key] = value.trim();
    }
  }

  if (typeof raw.category_id === "number" && Number.isInteger(raw.category_id) && raw.category_id > 0) {
    sanitized.category_id = raw.category_id;
  }
  if (typeof raw.value === "number" && Number.isFinite(raw.value) && raw.value >= 0) {
    sanitized.value = raw.value;
  }
  if (currencySchema.safeParse(raw.currency).success) {
    sanitized.currency = raw.currency as TrackingCurrency;
  }
  if (channelSchema.safeParse(raw.channel).success) {
    sanitized.channel = raw.channel as TrackingChannel;
  }

  setText("source");
  setText("utm_source");
  setText("utm_medium");
  setText("utm_campaign");
  setText("referral_code");
  setText("session_id");

  return sanitized;
}

export function validateTrackingEvent(input: TrackingEventInput) {
  return trackingEventSchema.safeParse({
    typ: input.typ,
    daten: sanitizeTrackingPayload(input.daten),
  });
}