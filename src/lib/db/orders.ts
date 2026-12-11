import { query, withTransaction } from "./index";
import { revalidatePublicCatalogCache } from "@/lib/cache/public-catalog";
import type { PoolClient } from "pg";
import { piiEncrypt, piiDecrypt, piiHash } from "@/lib/crypto/pii";
import type { Order, OrderItem, OrderStatus, PaymentStatus, Address } from "@/types/commerce";

// ---------------------------------------------------------------------------
// PII-Helfer für Orders: Adressen + IIN/BIN transparent ver-/entschlüsseln.
// Fallback auf plain-Spalten, bis Migration 079 die alten Spalten löscht.
// ---------------------------------------------------------------------------
function encryptAddress(addr: Address | Record<string, never> | null | undefined): string | null {
  if (!addr || Object.keys(addr).length === 0) return null;
  try {
    return piiEncrypt(JSON.stringify(addr));
  } catch (err) {
    console.error("[pii] Adressverschlüsselung fehlgeschlagen:", err);
    return null;
  }
}

function decryptAddress(encrypted: string | null | undefined, fallback: unknown): Address {
  if (!encrypted) {
    if (fallback && typeof fallback === "object") return fallback as Address;
    return { vorname: "", nachname: "", strasse: "", plz: "", ort: "", land: "" };
  }
  try {
    return JSON.parse(piiDecrypt(encrypted));
  } catch (err) {
    console.error("[pii] Adressentschlüsselung fehlgeschlagen:", err);
    if (fallback && typeof fallback === "object") return fallback as Address;
    return { vorname: "", nachname: "", strasse: "", plz: "", ort: "", land: "" };
  }
}

function encryptValue(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return piiEncrypt(value);
  } catch (err) {
    console.error("[pii] Wertverschlüsselung fehlgeschlagen:", err);
    return null;
  }
}

function decryptValue(encrypted: string | null | undefined, fallback: string | null | undefined): string | null {
  if (!encrypted) return fallback ?? null;
  try {
    return piiDecrypt(encrypted);
  } catch (err) {
    console.error("[pii] Wertentschlüsselung fehlgeschlagen:", err);
    return fallback ?? null;
  }
}

/**
 * Entschlüsselt PII-Felder eines Orders in-place (billing/shipping_address,
 * iin_snapshot, bin_snapshot). Nutzt verschlüsselte Spalten mit Fallback auf
 * plain-Spalten. Gibt denselben Objekt-Reference zurück.
 */
export function decryptOrder(order: Order | null): Order | null {
  if (!order) return null;
  const encryptedBilling = (order as unknown as { billing_address_encrypted?: string | null }).billing_address_encrypted;
  const encryptedShipping = (order as unknown as { shipping_address_encrypted?: string | null }).shipping_address_encrypted;
  const encryptedIin = (order as unknown as { iin_snapshot_encrypted?: string | null }).iin_snapshot_encrypted;
  const encryptedBin = (order as unknown as { bin_snapshot_encrypted?: string | null }).bin_snapshot_encrypted;

  order.billing_address = decryptAddress(encryptedBilling, order.billing_address);
  order.shipping_address = decryptAddress(encryptedShipping, order.shipping_address);
  order.iin_snapshot = decryptValue(encryptedIin, order.iin_snapshot ?? null);
  order.bin_snapshot = decryptValue(encryptedBin, order.bin_snapshot ?? null);

  return order;
}

/** Hash für IIN/BIN zur schnellen Deduplizierung / Suche (optional). */
export function hashIin(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return piiHash(value);
  } catch (err) {
    console.error("[pii] Hash fehlgeschlagen:", err);
    return null;
  }
}

async function inventoryLocationFuerOrder(client: PoolClient, salesChannelId?: string | null): Promise<string> {
  if (salesChannelId) {
    const channelLocation = await client.query<{ id: string }>(
      `SELECT sl.id
       FROM sebo.sales_channel_stock_locations scsl
       JOIN sebo.stock_locations sl ON sl.id = scsl.location_id
       WHERE scsl.sales_channel_id = $1
         AND scsl.aktiv = true
         AND sl.aktiv = true
       ORDER BY scsl.priority ASC, sl.is_default DESC, sl.name ASC
       LIMIT 1`,
      [salesChannelId],
    );
    if (channelLocation.rows[0]?.id) return channelLocation.rows[0].id;
  }

  const fallback = await client.query<{ id: string }>(
    `SELECT id FROM sebo.stock_locations
     WHERE aktiv = true
     ORDER BY is_default DESC, erstellt_am ASC
     LIMIT 1`,
  );
  const id = fallback.rows[0]?.id;
  if (!id) throw new Error("Keine aktive Stock Location für Inventory-Reservierung gefunden");
  return id;
}

async function ensureInventoryLevel(client: PoolClient, produktId: string, locationId: string): Promise<void> {
  await client.query(
    `INSERT INTO sebo.inventory_levels (produkt_id, location_id, stocked_quantity, reserved_quantity)
     SELECT p.id, $2::uuid, GREATEST(p.lagerbestand, 0), 0
     FROM sebo.produkte p
     WHERE p.id = $1
     ON CONFLICT (produkt_id, location_id) DO NOTHING`,
    [produktId, locationId],
  );
}

async function inventoryReservieren(client: PoolClient, input: {
  orderId: string;
  orderItemId: string;
  produktId: string;
  variantId?: string | null;
  produktName: string;
  menge: number;
  locationId: string;
}): Promise<void> {
  await ensureInventoryLevel(client, input.produktId, input.locationId);

  const reserveLevel = await client.query(
    `UPDATE sebo.inventory_levels
     SET reserved_quantity = reserved_quantity + $1,
         aktualisiert_am = now()
     WHERE produkt_id = $2
       AND location_id = $3
       AND stocked_quantity - reserved_quantity >= $1`,
    [input.menge, input.produktId, input.locationId],
  );
  if ((reserveLevel.rowCount ?? 0) === 0) {
    throw new InventoryUnavailableError(input.produktName);
  }

  const legacyReserve = await client.query(
    `UPDATE sebo.produkte
     SET lagerbestand = lagerbestand - $1
     WHERE id = $2
       AND lagerbestand >= $1
       AND verkauft = false
       AND (reserviert_bis IS NULL OR reserviert_bis <= now())`,
    [input.menge, input.produktId],
  );
  if ((legacyReserve.rowCount ?? 0) === 0) {
    throw new InventoryUnavailableError(input.produktName);
  }

  if (input.variantId) {
    const variantReserve = await client.query(
      `UPDATE sebo.product_variants
       SET inventory_quantity = CASE
             WHEN manage_inventory = true THEN inventory_quantity - $1
             ELSE inventory_quantity
           END,
           aktualisiert_am = now()
       WHERE id = $2
         AND produkt_id = $3
         AND aktiv = true
         AND (manage_inventory = false OR allow_backorder = true OR inventory_quantity >= $1)`,
      [input.menge, input.variantId, input.produktId],
    );
    if ((variantReserve.rowCount ?? 0) === 0) {
      throw new InventoryUnavailableError(input.produktName);
    }
  }

  await client.query(
    `INSERT INTO sebo.inventory_reservations
       (order_id, order_item_id, produkt_id, variant_id, location_id, quantity, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [
      input.orderId,
      input.orderItemId,
      input.produktId,
      input.variantId ?? null,
      input.locationId,
      input.menge,
      JSON.stringify({ source: "orderErstellen" }),
    ],
  );

  await client.query(
    `INSERT INTO sebo.stock_movements (produkt_id, typ, menge_delta, order_id)
     VALUES ($1, 'order_reserve', $2, $3)`,
    [input.produktId, -input.menge, input.orderId],
  );
}

async function promotionAdjustmentsErfassen(client: PoolClient, input: {
  orderId: string;
  couponId?: string | null;
  couponCode?: string | null;
  rabattCents: number;
  waehrung: string;
  items: Array<{ orderItemId: string; rabattCents: number; produktName: string }>;
}): Promise<void> {
  const orderRabatt = Math.max(0, Math.round(input.rabattCents));
  let orderAdjustmentId: string | null = null;
  let campaignId: string | null = null;

  if (input.couponId) {
    const campaign = await client.query<{ campaign_id: string | null }>(
      `SELECT campaign_id FROM sebo.coupons WHERE id = $1`,
      [input.couponId],
    );
    campaignId = campaign.rows[0]?.campaign_id ?? null;
  }

  if (orderRabatt > 0 || input.couponCode || input.couponId) {
    const adjustment = await client.query<{ id: string }>(
      `INSERT INTO sebo.order_adjustments
         (order_id, coupon_id, campaign_id, type, code, description, amount_cents, waehrung, source, source_key, metadata)
       VALUES ($1,$2,$3,'promotion',$4,$5,$6,$7,'checkout',$8,$9::jsonb)
       ON CONFLICT (order_id, source_key)
       DO UPDATE SET amount_cents = EXCLUDED.amount_cents,
                     coupon_id = EXCLUDED.coupon_id,
                     campaign_id = EXCLUDED.campaign_id,
                     code = EXCLUDED.code,
                     aktualisiert_am = now()
       RETURNING id`,
      [
        input.orderId,
        input.couponId ?? null,
        campaignId,
        input.couponCode?.toUpperCase() ?? null,
        input.couponCode ? `Coupon ${input.couponCode.toUpperCase()}` : "Promotion adjustment",
        orderRabatt,
        input.waehrung,
        input.couponId ? `coupon:${input.couponId}` : "order:promotion",
        JSON.stringify({ source: "orderErstellen", medusa_concept: "order_adjustment" }),
      ],
    );
    orderAdjustmentId = adjustment.rows[0].id;
  }

  for (const item of input.items) {
    const itemRabatt = Math.max(0, Math.round(item.rabattCents));
    if (itemRabatt <= 0) continue;
    await client.query(
      `INSERT INTO sebo.order_item_adjustments
         (order_id, order_item_id, order_adjustment_id, type, code, description, amount_cents, waehrung, source, source_key, metadata)
       VALUES ($1,$2,$3,'item_discount',$4,$5,$6,$7,'checkout',$8,$9::jsonb)
       ON CONFLICT (order_item_id, source_key)
       DO UPDATE SET amount_cents = EXCLUDED.amount_cents,
                     order_adjustment_id = EXCLUDED.order_adjustment_id,
                     aktualisiert_am = now()`,
      [
        input.orderId,
        item.orderItemId,
        orderAdjustmentId,
        input.couponCode?.toUpperCase() ?? null,
        `Item discount · ${item.produktName}`,
        itemRabatt,
        input.waehrung,
        orderAdjustmentId ? `parent:${orderAdjustmentId}` : "item:discount",
        JSON.stringify({ source: "orderErstellen", medusa_concept: "order_item_adjustment" }),
      ],
    );
  }
}

async function taxLinesErfassen(client: PoolClient, input: {
  orderId: string;
  waehrung: string;
  shippingCountry?: string | null;
  taxTotalCents: number;
  items: Array<{
    orderItemId: string;
    produktName: string;
    taxRate: number;
    taxAmountCents: number;
    taxExempt: boolean;
    taxableCents: number;
  }>;
}): Promise<void> {
  const country = input.shippingCountry?.trim().toUpperCase() || "KZ";
  const rateGroups = new Map<number, { amount: number; taxable: number; itemIds: string[] }>();

  const region = await client.query<{ id: string | null; name: string | null; handle: string | null }>(
    `SELECT id, name, handle
     FROM sebo.tax_regions
     WHERE aktiv = true AND (country_code = $1 OR is_default = true)
     ORDER BY CASE WHEN country_code = $1 THEN 0 ELSE 1 END, is_default DESC
     LIMIT 1`,
    [country],
  );
  const taxRegion = region.rows[0] ?? { id: null, name: null, handle: null };

  for (const item of input.items) {
    const rate = item.taxExempt ? 0 : Number(item.taxRate || 0);
    const amount = Math.max(0, Math.round(item.taxAmountCents || 0));
    const taxable = Math.max(0, Math.round(item.taxableCents || 0));
    const current = rateGroups.get(rate) ?? { amount: 0, taxable: 0, itemIds: [] };
    current.amount += amount;
    current.taxable += taxable;
    current.itemIds.push(item.orderItemId);
    rateGroups.set(rate, current);
  }

  const orderTaxLineIds = new Map<number, string>();
  for (const [rate, group] of rateGroups.entries()) {
    const line = await client.query<{ id: string }>(
      `INSERT INTO sebo.order_tax_lines
         (order_id, tax_region_id, title, code, rate, amount_cents, taxable_cents, waehrung, source, source_key, metadata)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'checkout',$9,$10::jsonb)
       ON CONFLICT (order_id, source_key)
       DO UPDATE SET amount_cents = EXCLUDED.amount_cents,
                     taxable_cents = EXCLUDED.taxable_cents,
                     tax_region_id = EXCLUDED.tax_region_id,
                     aktualisiert_am = now()
       RETURNING id`,
      [
        input.orderId,
        taxRegion.id,
        rate === 0 ? "Tax exempt" : `VAT ${rate}%`,
        rate === 0 ? "tax-exempt" : `vat-${rate}`,
        rate,
        group.amount,
        group.taxable,
        input.waehrung,
        `rate:${rate}`,
        JSON.stringify({ source: "orderErstellen", country, tax_region_handle: taxRegion.handle, item_count: group.itemIds.length }),
      ],
    );
    orderTaxLineIds.set(rate, line.rows[0].id);
  }

  for (const item of input.items) {
    const rate = item.taxExempt ? 0 : Number(item.taxRate || 0);
    const amount = Math.max(0, Math.round(item.taxAmountCents || 0));
    const taxable = Math.max(0, Math.round(item.taxableCents || 0));
    await client.query(
      `INSERT INTO sebo.order_item_tax_lines
         (order_id, order_item_id, order_tax_line_id, tax_region_id, title, code, rate,
          amount_cents, taxable_cents, waehrung, source, source_key, metadata)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'checkout',$11,$12::jsonb)
       ON CONFLICT (order_item_id, source_key)
       DO UPDATE SET amount_cents = EXCLUDED.amount_cents,
                     taxable_cents = EXCLUDED.taxable_cents,
                     order_tax_line_id = EXCLUDED.order_tax_line_id,
                     tax_region_id = EXCLUDED.tax_region_id,
                     aktualisiert_am = now()`,
      [
        input.orderId,
        item.orderItemId,
        orderTaxLineIds.get(rate) ?? null,
        taxRegion.id,
        item.taxExempt ? `Tax exempt · ${item.produktName}` : `VAT ${rate}% · ${item.produktName}`,
        item.taxExempt ? "tax-exempt" : `vat-${rate}`,
        rate,
        amount,
        taxable,
        input.waehrung,
        `item-tax:${rate}`,
        JSON.stringify({ source: "orderErstellen", product_name: item.produktName, tax_exempt: item.taxExempt }),
      ],
    );
  }
}

async function orderPaidEffectsEinreihen(client: PoolClient, orderId: string): Promise<void> {
  await client.query(
    `INSERT INTO sebo.order_paid_effects (order_id, effect_type)
     SELECT $1, effect_type
       FROM unnest(ARRAY['coupon','loyalty_redeem','loyalty_credit','notification','email']::text[]) AS effect_type
     ON CONFLICT (order_id, effect_type) DO NOTHING`,
    [orderId],
  );
}

async function inventoryReservationsFreigeben(
  client: PoolClient,
  orderId: string,
  grund: string,
  finalStatus: "released" | "expired" = "released",
): Promise<void> {
  const reservations = await client.query<{
    id: string;
    produkt_id: string | null;
    variant_id: string | null;
    location_id: string;
    quantity: number;
  }>(
    `SELECT id, produkt_id, variant_id, location_id, quantity
     FROM sebo.inventory_reservations
     WHERE order_id = $1 AND status = 'active'
     FOR UPDATE`,
    [orderId],
  );

  for (const reservation of reservations.rows) {
    await client.query(
      `UPDATE sebo.inventory_reservations
       SET status = $2, aktualisiert_am = now(), metadata = metadata || $3::jsonb
       WHERE id = $1`,
      [reservation.id, finalStatus, JSON.stringify({ release_reason: grund })],
    );

    if (reservation.produkt_id) {
      await client.query(
        `UPDATE sebo.inventory_levels
         SET reserved_quantity = GREATEST(reserved_quantity - $1, 0),
             aktualisiert_am = now()
         WHERE produkt_id = $2 AND location_id = $3`,
        [reservation.quantity, reservation.produkt_id, reservation.location_id],
      );
      await client.query(
        `UPDATE sebo.produkte SET lagerbestand = lagerbestand + $1 WHERE id = $2`,
        [reservation.quantity, reservation.produkt_id],
      );
      if (reservation.variant_id) {
        await client.query(
          `UPDATE sebo.product_variants
           SET inventory_quantity = CASE
                 WHEN manage_inventory = true THEN inventory_quantity + $1
                 ELSE inventory_quantity
               END,
               aktualisiert_am = now()
           WHERE id = $2`,
          [reservation.quantity, reservation.variant_id],
        );
      }
      await client.query(
        `INSERT INTO sebo.stock_movements (produkt_id, typ, menge_delta, order_id, notiz)
         VALUES ($1, 'order_release', $2, $3, $4)`,
        [reservation.produkt_id, reservation.quantity, orderId, grund],
      );
    }
  }

  if (reservations.rows.length > 0) return;

  const vorhandeneReservations = await client.query<{ id: string }>(
    `SELECT id
       FROM sebo.inventory_reservations
      WHERE order_id = $1
      LIMIT 1
      FOR UPDATE`,
    [orderId],
  );
  if (vorhandeneReservations.rows.length > 0) return;

  // Legacy fallback ausschließlich für Orders, die vor inventory_reservations entstanden.
  const itemsRes = await client.query<{ produkt_id: string | null; menge: number }>(
    `SELECT produkt_id, menge FROM sebo.order_items WHERE order_id = $1`,
    [orderId],
  );
  for (const item of itemsRes.rows) {
    if (!item.produkt_id) continue;
    await client.query(
      `UPDATE sebo.produkte SET lagerbestand = lagerbestand + $1 WHERE id = $2`,
      [item.menge, item.produkt_id],
    );
    await client.query(
      `INSERT INTO sebo.stock_movements (produkt_id, typ, menge_delta, order_id, notiz)
       VALUES ($1, 'order_release', $2, $3, $4)`,
      [item.produkt_id, item.menge, orderId, grund],
    );
  }
}

export async function inventoryReservationsErfuellen(client: PoolClient, orderId: string): Promise<void> {
  const reservations = await client.query<{
    id: string;
    produkt_id: string | null;
    location_id: string;
    quantity: number;
  }>(
    `SELECT id, produkt_id, location_id, quantity
     FROM sebo.inventory_reservations
     WHERE order_id = $1 AND status = 'active'
     FOR UPDATE`,
    [orderId],
  );

  for (const reservation of reservations.rows) {
    if (reservation.produkt_id) {
      await client.query(
        `UPDATE sebo.inventory_levels
         SET stocked_quantity = GREATEST(stocked_quantity - $1, 0),
             reserved_quantity = GREATEST(reserved_quantity - $1, 0),
             aktualisiert_am = now()
         WHERE produkt_id = $2 AND location_id = $3`,
        [reservation.quantity, reservation.produkt_id, reservation.location_id],
      );
    }
    await client.query(
      `UPDATE sebo.inventory_reservations
       SET status = 'fulfilled', aktualisiert_am = now()
       WHERE id = $1`,
      [reservation.id],
    );
  }
}

export interface OrderCreateInput {
  customer_id?:    string;
  customer_email:  string;
  customer_name?:  string;
  items: Array<{
    produkt_id:        string | null;
    variant_id?:       string | null;
    produkt_name:      string;
    produkt_slug?:     string;
    produkt_bild_url?: string;
    menge:             number;
    einzelpreis_cents: number;
    rabatt_cents?:     number;
    tax_rate:          number;
    tax_amount_cents:  number;
    tax_exempt:        boolean;
  }>;
  subtotal_cents:   number;
  rabatt_cents?:    number;
  versand_cents?:   number;
  tax_total_cents:  number;
  total_cents:      number;
  waehrung?:        string;
  billing_address:  Address;
  shipping_address: Address;
  versandart?:      string;
  coupon_id?:       string;
  coupon_code?:     string;
  customer_type:    string;
  reverse_charge?:  boolean;
  ust_id?:          string;
  iin_snapshot?:    string;
  bin_snapshot?:    string;
  kunden_notiz?:    string;
  stripe_session_id?: string;
  /** Setzt den Payment-Intent/Charge schon bei der Erstellung — so greift die
   *  Idempotenz-Prüfung (stripe_payment_intent) auch nach einem Crash zwischen
   *  Order-Insert und Status-Update (verhindert doppelte Orders beim Retry). */
  stripe_payment_intent?: string;
  sales_channel_id?: string;
  shipping_option_id?: string;
  price_list_id?: string;
  checkout_idempotency_key?: string;
  checkout_request_hash?: string;
}

export interface IdempotentOrderCreateInput extends OrderCreateInput {
  checkout_idempotency_key: string;
  checkout_request_hash: string;
}

export interface IdempotentOrderCreateResult {
  order: Order;
  created: boolean;
}

export class CheckoutIdempotencyConflictError extends Error {
  readonly code = "CHECKOUT_IDEMPOTENCY_CONFLICT";

  constructor() {
    super("Idempotency-Key wurde bereits für einen anderen Checkout-Request verwendet");
    this.name = "CheckoutIdempotencyConflictError";
  }
}

export class InventoryUnavailableError extends Error {
  readonly code = "INVENTORY_UNAVAILABLE";

  constructor(produktName: string) {
    super(`Nicht verfügbar oder aktiv reserviert: "${produktName}"`);
    this.name = "InventoryUnavailableError";
  }
}

export async function orderErstellen(data: OrderCreateInput): Promise<Order> {
  const order = await withTransaction((client) => orderErstellenMitClient(client, data));
  orderErstellungNachCommit(order);
  return order;
}

export async function orderByCheckoutIdempotency(
  idempotencyKey: string,
  requestHash: string,
): Promise<Order | null> {
  const existing = await query<Order & { checkout_request_hash: string | null }>(
    `SELECT * FROM sebo.orders WHERE checkout_idempotency_key = $1 LIMIT 1`,
    [idempotencyKey],
  );
  if (!existing.rows[0]) return null;
  if (existing.rows[0].checkout_request_hash !== requestHash) {
    throw new CheckoutIdempotencyConflictError();
  }
  return existing.rows[0];
}

export async function orderCheckoutIdempotencyFreigeben(
  orderId: string,
  idempotencyKey: string,
): Promise<boolean> {
  const result = await query<{ id: string }>(
    `UPDATE sebo.orders
     SET checkout_idempotency_key = NULL,
         checkout_request_hash = NULL,
         aktualisiert_am = now()
     WHERE id = $1
       AND checkout_idempotency_key = $2
       AND status = 'cancelled'
     RETURNING id`,
    [orderId, idempotencyKey],
  );
  return result.rowCount === 1;
}

export async function orderCancelnWennPending(
  orderId: string,
  grund: string,
): Promise<boolean> {
  return withTransaction(async (client) => {
    const current = await client.query<{ status: OrderStatus }>(
      `SELECT status FROM sebo.orders WHERE id = $1 FOR UPDATE`,
      [orderId],
    );
    if (current.rows[0]?.status !== "pending") return false;

    await inventoryReservationsFreigeben(client, orderId, grund);
    await client.query(
      `UPDATE sebo.orders
       SET status = 'cancelled',
           storniert_am = now(),
           storniert_grund = $2,
           aktualisiert_am = now()
       WHERE id = $1`,
      [orderId, grund],
    );
    return true;
  });
}

export async function orderProviderfreiCancelnWennPending(
  orderId: string,
  grund: string,
): Promise<boolean> {
  return withTransaction(async (client) => {
    const current = await client.query<{
      status: OrderStatus;
      payment_method: string | null;
      stripe_session_id: string | null;
    }>(
      `SELECT status, payment_method, stripe_session_id
         FROM sebo.orders WHERE id = $1 FOR UPDATE`,
      [orderId],
    );
    const row = current.rows[0];
    if (
      row?.status !== "pending"
      || row.payment_method !== null
      || row.stripe_session_id !== null
    ) return false;

    await inventoryReservationsFreigeben(client, orderId, grund);
    await client.query(
      `UPDATE sebo.orders
          SET status = 'cancelled',
              storniert_am = now(),
              storniert_grund = $2,
              aktualisiert_am = now()
        WHERE id = $1`,
      [orderId, grund],
    );
    return true;
  });
}

export async function orderStripeSessionVerknuepfenWennFrei(
  orderId: string,
  stripeSessionId: string,
): Promise<Order | null> {
  const result = await query<Order>(
    `UPDATE sebo.orders
     SET stripe_session_id = $1,
         aktualisiert_am = now()
     WHERE id = $2
       AND (stripe_session_id IS NULL OR stripe_session_id = $1)
     RETURNING *`,
    [stripeSessionId, orderId],
  );
  return result.rows[0] ? decryptOrder(result.rows[0]) : null;
}

export async function orderStripePaymentIntentVerknuepfenWennFrei(
  orderId: string,
  stripePaymentIntent: string,
): Promise<Order | null> {
  const result = await query<Order>(
    `UPDATE sebo.orders
     SET stripe_payment_intent = $1,
         aktualisiert_am = now()
     WHERE id = $2
       AND payment_method = 'stripe_card'
       AND (stripe_payment_intent IS NULL OR stripe_payment_intent = $1)
     RETURNING *`,
    [stripePaymentIntent, orderId],
  );
  return result.rows[0] ? decryptOrder(result.rows[0]) : null;
}

export async function orderPendingCancelnUndIdempotencyFreigeben(
  orderId: string,
  idempotencyKey: string,
  grund: string,
): Promise<boolean> {
  return withTransaction(async (client) => {
    const locked = await client.query<{
      status: OrderStatus;
      checkout_idempotency_key: string | null;
    }>(
      `SELECT status, checkout_idempotency_key
       FROM sebo.orders
       WHERE id = $1
       FOR UPDATE`,
      [orderId],
    );
    const order = locked.rows[0];
    if (
      !order
      || order.status !== "pending"
      || order.checkout_idempotency_key !== idempotencyKey
    ) {
      return false;
    }

    await inventoryReservationsFreigeben(client, orderId, grund);
    const updated = await client.query<{ id: string }>(
      `UPDATE sebo.orders
       SET status = 'cancelled',
           storniert_am = now(),
           storniert_grund = $1,
           checkout_idempotency_key = NULL,
           checkout_request_hash = NULL,
           aktualisiert_am = now()
       WHERE id = $2
         AND status = 'pending'
         AND checkout_idempotency_key = $3
       RETURNING id`,
      [grund, orderId, idempotencyKey],
    );
    return updated.rowCount === 1;
  });
}

/**
 * Atomare, retry-sichere Ordererstellung für öffentliche Checkout-Kanäle.
 * Der Advisory Lock serialisiert auch zwei Requests, bei denen die Unique-Zeile
 * beim ersten Lookup noch nicht existiert. Der Request-Hash verhindert, dass ein
 * Client denselben Key für einen veränderten Warenkorb verwendet.
 */
export async function orderErstellenIdempotent(
  data: IdempotentOrderCreateInput,
): Promise<IdempotentOrderCreateResult> {
  const result = await withTransaction(async (client) => {
    await client.query(
      `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
      [data.checkout_idempotency_key],
    );

    const existing = await client.query<Order & { checkout_request_hash: string | null }>(
      `SELECT * FROM sebo.orders WHERE checkout_idempotency_key = $1 LIMIT 1`,
      [data.checkout_idempotency_key],
    );
    if (existing.rows[0]) {
      if (existing.rows[0].checkout_request_hash !== data.checkout_request_hash) {
        throw new CheckoutIdempotencyConflictError();
      }
      return { order: existing.rows[0], created: false };
    }

    const order = await orderErstellenMitClient(client, data);
    return { order, created: true };
  });

  if (result.created) orderErstellungNachCommit(result.order);
  return result;
}

/** Erstellt Order und abhängige Commerce-Datensätze auf einem vorhandenen Transaktions-Client. */
export async function orderErstellenMitClient(client: PoolClient, data: OrderCreateInput): Promise<Order> {
    // Verschlüsselte PII-Spalten vorbereiten
    const billingEncrypted  = encryptAddress(data.billing_address);
    const shippingEncrypted = encryptAddress(data.shipping_address);
    const iinEncrypted      = encryptValue(data.iin_snapshot);
    const binEncrypted      = encryptValue(data.bin_snapshot);

    // Order erstellen
    const orderRes = await client.query<Order>(
      `INSERT INTO sebo.orders
         (customer_id, customer_email, customer_name, status,
          subtotal_cents, rabatt_cents, versand_cents, tax_total_cents, total_cents, waehrung,
          billing_address, shipping_address, billing_address_encrypted, shipping_address_encrypted,
          versandart,
          coupon_id, coupon_code_snapshot,
          customer_type_snapshot, reverse_charge, ust_id_snapshot,
          iin_snapshot, bin_snapshot, iin_snapshot_encrypted, bin_snapshot_encrypted,
          kunden_notiz, stripe_session_id, stripe_payment_intent,
          sales_channel_id, shipping_option_id, price_list_id,
          checkout_idempotency_key, checkout_request_hash)
       VALUES ($1,$2,$3,'pending',
               $4,$5,$6,$7,$8,$9,
               $10::jsonb,$11::jsonb,$12,$13,
               $14,
               $15,$16,
               $17,$18,$19,
               $20,$21,$22,$23,
               $24,$25,$26,
               $27,$28,$29,
               $30,$31)
       RETURNING *`,
      [
        data.customer_id ?? null,
        data.customer_email.toLowerCase(),
        data.customer_name ?? null,
        data.subtotal_cents,
        data.rabatt_cents ?? 0,
        data.versand_cents ?? 0,
        data.tax_total_cents,
        data.total_cents,
        data.waehrung ?? "KZT",
        JSON.stringify(data.billing_address),
        JSON.stringify(data.shipping_address),
        billingEncrypted,
        shippingEncrypted,
        data.versandart ?? "standard",
        data.coupon_id ?? null,
        data.coupon_code ?? null,
        data.customer_type,
        data.reverse_charge ?? false,
        data.ust_id ?? null,
        data.iin_snapshot ?? null,
        data.bin_snapshot ?? null,
        iinEncrypted,
        binEncrypted,
        data.kunden_notiz ?? null,
        data.stripe_session_id ?? null,
        data.stripe_payment_intent ?? null,
        data.sales_channel_id ?? null,
        data.shipping_option_id ?? null,
        data.price_list_id ?? null,
        data.checkout_idempotency_key ?? null,
        data.checkout_request_hash ?? null,
      ]
    );
    const order = orderRes.rows[0];

    // Items + Medusa-style Inventory-Reservierung
    const inventoryLocationId = await inventoryLocationFuerOrder(client, data.sales_channel_id ?? null);
    const adjustmentItems: Array<{ orderItemId: string; rabattCents: number; produktName: string }> = [];
    const taxItems: Array<{ orderItemId: string; produktName: string; taxRate: number; taxAmountCents: number; taxExempt: boolean; taxableCents: number }> = [];
    for (const item of data.items) {
      const zeile_total = item.einzelpreis_cents * item.menge - (item.rabatt_cents ?? 0);

      const itemRes = await client.query<{ id: string }>(
        `INSERT INTO sebo.order_items
           (order_id, produkt_id, variant_id, produkt_name, produkt_slug, produkt_bild_url,
            menge, einzelpreis_cents, rabatt_cents,
            tax_rate, tax_amount_cents, tax_exempt, zeile_total_cents)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING id`,
        [
          order.id, item.produkt_id, item.variant_id ?? null, item.produkt_name,
          item.produkt_slug ?? null, item.produkt_bild_url ?? null,
          item.menge, item.einzelpreis_cents, item.rabatt_cents ?? 0,
          item.tax_rate, item.tax_amount_cents, item.tax_exempt, zeile_total,
        ]
      );
      adjustmentItems.push({
        orderItemId: itemRes.rows[0].id,
        rabattCents: item.rabatt_cents ?? 0,
        produktName: item.produkt_name,
      });
      taxItems.push({
        orderItemId: itemRes.rows[0].id,
        produktName: item.produkt_name,
        taxRate: item.tax_rate,
        taxAmountCents: item.tax_amount_cents,
        taxExempt: item.tax_exempt,
        taxableCents: Math.max(0, zeile_total - item.tax_amount_cents),
      });

      if (item.produkt_id) {
        await inventoryReservieren(client, {
          orderId: order.id,
          orderItemId: itemRes.rows[0].id,
          produktId: item.produkt_id,
          variantId: item.variant_id ?? null,
          produktName: item.produkt_name,
          menge: item.menge,
          locationId: inventoryLocationId,
        });
      }
    }

    await promotionAdjustmentsErfassen(client, {
      orderId: order.id,
      couponId: data.coupon_id ?? null,
      couponCode: data.coupon_code ?? null,
      rabattCents: data.rabatt_cents ?? 0,
      waehrung: data.waehrung ?? "KZT",
      items: adjustmentItems,
    });

    await taxLinesErfassen(client, {
      orderId: order.id,
      waehrung: data.waehrung ?? "KZT",
      shippingCountry: data.shipping_address?.land,
      taxTotalCents: data.tax_total_cents,
      items: taxItems,
    });

    return order;
}

/** Side-Effects, die erst nach einem erfolgreichen DB-Commit starten dürfen. */
export function orderErstellungNachCommit(order: Pick<Order, "id" | "customer_id">): void {
  try {
    revalidatePublicCatalogCache();
  } catch (err) {
    console.warn("[order-cache-revalidate]", err);
  }
  if (order.customer_id) {
    import("@/lib/notifications/customer-telegram")
      .then(m => m.notifyOrderPlaced(order.id))
      .catch(err => console.warn("[order-notify-placed]", err));
  }
}

/** Order per ID (inkl. items) */
export async function orderById(id: string, scope?: { customerId: string }): Promise<Order | null> {
  const orderRes = scope
    ? await query<Order>(`SELECT * FROM sebo.orders WHERE id = $1 AND customer_id = $2`, [id, scope.customerId])
    : await query<Order>(`SELECT * FROM sebo.orders WHERE id = $1`, [id]);
  if (!orderRes.rows[0]) return null;
  const itemsRes = await query<OrderItem>(
    `SELECT * FROM sebo.order_items WHERE order_id = $1 ORDER BY erstellt_am`,
    [id]
  );
  return decryptOrder({ ...orderRes.rows[0], items: itemsRes.rows });
}

/** Order per Stripe-Session */
export async function orderByStripeSession(sessionId: string): Promise<Order | null> {
  const r = await query<Order>(
    `SELECT * FROM sebo.orders WHERE stripe_session_id = $1`,
    [sessionId]
  );
  return decryptOrder(r.rows[0] ?? null);
}

/** Status-Update */
export async function orderStatusUpdate(
  id: string,
  status: OrderStatus,
  extra?: { stripe_payment_intent?: string; bezahlt?: boolean; tracking?: { nummer: string; url?: string } }
): Promise<void> {
  const felder: string[] = ["status = $1"];
  const werte:  unknown[] = [status];
  let idx = 2;

  if (extra?.stripe_payment_intent) {
    felder.push(`stripe_payment_intent = $${idx++}`);
    werte.push(extra.stripe_payment_intent);
  }
  if (extra?.bezahlt) {
    felder.push(`bezahlt_am = now()`);
  }
  if (status === "paid") {
    felder.push(`payment_status = CASE WHEN status = 'pending' THEN 'paid' ELSE payment_status END`);
  }
  if (extra?.tracking) {
    felder.push(`tracking_nummer = $${idx++}`, `tracking_url = $${idx++}`, `versendet_am = now()`);
    werte.push(extra.tracking.nummer, extra.tracking.url ?? null);
  }

  const erlaubteUebergaenge: Record<OrderStatus, readonly OrderStatus[]> = {
    pending: ["pending", "paid"],
    paid: ["paid", "fulfilled"],
    fulfilled: ["fulfilled", "completed"],
    completed: ["completed"],
    cancelled: ["cancelled"],
    refunded: ["refunded"],
  };

  let statusChanged = false;
  await withTransaction(async client => {
    const current = await client.query<{ status: OrderStatus }>(
      `SELECT status FROM sebo.orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const von = current.rows[0]?.status;
    if (!von) throw new Error(`Order nicht gefunden: ${id}`);
    if (!erlaubteUebergaenge[von].includes(status)) {
      throw new Error(`Ungültiger Order-Statusübergang: ${von} → ${status}`);
    }
    statusChanged = von !== status;

    werte.push(id);
    await client.query(
      `UPDATE sebo.orders SET ${felder.join(", ")} WHERE id = $${idx}`,
      werte,
    );

    if (status === "paid") {
      await orderPaidEffectsEinreihen(client, id);
    }
    if (status === "fulfilled") {
      await inventoryReservationsErfuellen(client, id);
    }
  });

  if (status !== "paid" && statusChanged) {
    // Telegram-Notification je nach Status. Async — kein await, damit
    // Admin-UI nicht auf Telegram-API wartet.
    void notifyOrderStatusChange(id, status, extra?.tracking);
  }
}

export type OrderPaidTransition = "transitioned" | "already-paid" | "advanced";

/**
 * Atomare Payment-Transition für Provider-Webhooks.
 * Nur pending darf zu paid werden; fortgeschrittene/terminale Zustände werden
 * niemals zurückgesetzt. Ausschließlich der CAS-Gewinner löst Side-Effects aus.
 */
export async function orderAlsBezahltMarkierenWennPending(
  id: string,
  providerPaymentReference: string,
): Promise<OrderPaidTransition> {
  const transition = await withTransaction(async (client): Promise<OrderPaidTransition> => {
    const current = await client.query<{ status: OrderStatus; payment_status: PaymentStatus }>(
      `SELECT status, payment_status FROM sebo.orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const status = current.rows[0]?.status;
    if (!status) throw new Error(`Order nicht gefunden: ${id}`);
    if (status === "paid" || status === "fulfilled" || status === "completed") {
      // Preserve fulfillment and any refund when providers deliver late/replay.
      if (current.rows[0].payment_status === "refunded") return "advanced";
      if (current.rows[0].payment_status === "partial") {
        const refund = await client.query<{ exists: boolean }>(
          `SELECT EXISTS (SELECT 1 FROM sebo.refund_records
            WHERE order_id=$1 AND status='succeeded' AND amount_cents>0) AS exists`, [id],
        );
        if (refund.rows[0].exists) return "advanced";
      }
      await client.query(
        `UPDATE sebo.orders SET payment_status='paid',bezahlt_am=COALESCE(bezahlt_am,now()),
          stripe_payment_intent=CASE WHEN payment_method='stripe_card' THEN $2 ELSE stripe_payment_intent END
         WHERE id=$1`,[id,providerPaymentReference],
      );
      await orderPaidEffectsEinreihen(client, id);
      return "already-paid";
    }
    if (status !== "pending") return "advanced";

    await client.query(
      `UPDATE sebo.orders
       SET status = 'paid', payment_status = 'paid',
           stripe_payment_intent = CASE
             WHEN payment_method = 'stripe_card' THEN $1
             ELSE stripe_payment_intent
           END,
           payment_reference = CASE
             WHEN payment_method <> 'stripe_card' THEN COALESCE(payment_reference, $1)
             ELSE payment_reference
           END,
           bezahlt_am = now()
       WHERE id = $2`,
      [providerPaymentReference, id],
    );
    await orderPaidEffectsEinreihen(client, id);
    return "transitioned";
  });

  return transition;
}

/** Interner Helper: passende Notification je Status-Übergang triggern. */
async function notifyOrderStatusChange(
  orderId: string,
  status:  OrderStatus,
  tracking?: { nummer: string; url?: string },
): Promise<void> {
  try {
    const mod = await import("@/lib/notifications/customer-telegram");
    // WICHTIG: await statt `return promise` — sonst entkommt eine Rejection dem
    // try/catch (return wartet nicht) und wird zur unhandled rejection.
    if (status === "paid")        await mod.notifyOrderPaid(orderId);
    else if (status === "fulfilled") await mod.notifyOrderShipped(orderId, tracking);
    else if (status === "cancelled") await mod.notifyOrderCancelled(orderId);
    // 'pending' / 'completed' / 'refunded' bewusst ohne Push
  } catch (err) {
    console.warn("[order-notify-status]", err);
  }
}

/** Notizen aktualisieren (intern + Kunde) */
export async function orderNotizenAktualisieren(
  id: string,
  interne_notiz: string | null,
  kunden_notiz:  string | null
): Promise<void> {
  await query(
    `UPDATE sebo.orders
     SET interne_notiz = $1, kunden_notiz = $2, aktualisiert_am = now()
     WHERE id = $3`,
    [interne_notiz, kunden_notiz, id]
  );
}

/** Tracking aktualisieren (ohne Status-Wechsel) */
export async function orderTrackingAktualisieren(
  id: string,
  tracking_nummer: string | null,
  tracking_url:    string | null
): Promise<void> {
  await query(
    `UPDATE sebo.orders
     SET tracking_nummer = $1,
         tracking_url    = $2,
         versendet_am    = COALESCE(versendet_am, CASE WHEN $1 IS NOT NULL THEN now() END),
         aktualisiert_am = now()
     WHERE id = $3`,
    [tracking_nummer, tracking_url, id]
  );
}

/** Order canceln + Inventory-Reservation freigeben */
export async function orderCanceln(id: string, grund: string): Promise<void> {
  await withTransaction(async (client) => {
    const order = await client.query<{
      status: OrderStatus;
      payment_method: string | null;
      payment_status: PaymentStatus;
    }>(
      `SELECT status, payment_method, payment_status
       FROM sebo.orders
       WHERE id = $1
       FOR UPDATE`,
      [id],
    );
    if (!order.rows[0]) throw new Error("Bestellung nicht gefunden");
    if (order.rows[0].status === "cancelled") return;
    if (order.rows[0].status !== "pending") {
      throw new Error(
        `Bestellung im Status ${order.rows[0].status} ist ohne Refund-Workflow nicht stornierbar`,
      );
    }
    if (["paid", "partial", "refunded"].includes(order.rows[0].payment_status)) {
      throw new Error("Bereits bezahlte, angezahlte oder refundierte Bestellung ist ohne Refund-Workflow nicht stornierbar");
    }
    if (
      order.rows[0].payment_method
      && ["unpaid", "pending", "partial"].includes(order.rows[0].payment_status)
      && !(order.rows[0].payment_status === "unpaid"
        && ["bank_transfer", "vor_ort"].includes(order.rows[0].payment_method))
    ) {
      throw new Error("Aktive Providerzahlung muss vor der Stornierung terminal fehlschlagen");
    }

    await inventoryReservationsFreigeben(client, id, grund);

    await client.query(
      `UPDATE sebo.orders
       SET status = 'cancelled', storniert_am = now(), storniert_grund = $1
       WHERE id = $2`,
      [grund, id]
    );
  });
}

// ---------------------------------------------------------------------------
// Listen-Queries
// ---------------------------------------------------------------------------
export interface PaginierteOrders {
  items:  Order[];
  gesamt: number;
  seite:  number;
  seiten: number;
}

export async function ordersListe(params: {
  admin_archived?: boolean;
  seite?:        number;
  limit?:        number;
  status?:       OrderStatus | "";
  customer_id?:  string;
  suche?:        string;
}): Promise<PaginierteOrders> {
  const seite  = Math.max(1, params.seite ?? 1);
  const limit  = Math.min(100, params.limit ?? 20);
  const offset = (seite - 1) * limit;

  const conds: string[] = [];
  const vals:  unknown[] = [];
  let idx = 1;

  if (typeof params.admin_archived === 'boolean') {
    conds.push(params.admin_archived ? 'admin_archived_at IS NOT NULL' : 'admin_archived_at IS NULL');
  }
  if (params.status) {
    conds.push(`status = $${idx++}`);
    vals.push(params.status);
  }
  if (params.customer_id) {
    conds.push(`customer_id = $${idx++}`);
    vals.push(params.customer_id);
  }
  if (params.suche) {
    conds.push(`(customer_email ILIKE $${idx} OR customer_name ILIKE $${idx} OR order_number::text ILIKE $${idx})`);
    vals.push(`%${params.suche}%`);
    idx++;
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";

  const [c, d] = await Promise.all([
    query<{ gesamt: number }>(`SELECT COUNT(*)::int AS gesamt FROM sebo.orders ${where}`, vals),
    query<Order>(
      `SELECT * FROM sebo.orders ${where} ORDER BY erstellt_am DESC LIMIT $${idx} OFFSET $${idx + 1}`,
      [...vals, limit, offset]
    ),
  ]);
  const gesamt = c.rows[0]?.gesamt ?? 0;
  return { items: d.rows.map((o: Order) => decryptOrder(o)!).filter(Boolean) as Order[], gesamt, seite, seiten: Math.ceil(gesamt / limit) };
}

/** Eigene Orders eines Customers */
export async function ordersFuerCustomer(customerId: string): Promise<Order[]> {
  const r = await query<Order>(
    `SELECT * FROM sebo.orders WHERE customer_id = $1 ORDER BY erstellt_am DESC`,
    [customerId]
  );
  return r.rows.map((o: Order) => decryptOrder(o)!).filter(Boolean);
}

/** Orders eines Kunden inkl. kompakter Item-Vorschau (Anzahl + erste Bilder) —
 *  für die Mini-App-Liste, vermeidet N+1 durch aggregierte Sub-Selects. */
export type OrderMitVorschau = Order & { item_count: number; vorschau_bilder: string[] };

export async function ordersFuerCustomerVorschau(customerId: string): Promise<OrderMitVorschau[]> {
  const r = await query<OrderMitVorschau>(
    `SELECT
       o.*,
       (SELECT COUNT(*)::int FROM sebo.order_items oi WHERE oi.order_id = o.id) AS item_count,
       COALESCE((
         SELECT json_agg(x.produkt_bild_url)
         FROM (
           SELECT oi.produkt_bild_url
           FROM sebo.order_items oi
           WHERE oi.order_id = o.id AND oi.produkt_bild_url IS NOT NULL
           ORDER BY oi.erstellt_am
           LIMIT 4
         ) x
       ), '[]') AS vorschau_bilder
     FROM sebo.orders o
     WHERE o.customer_id = $1
     ORDER BY o.erstellt_am DESC`,
    [customerId]
  );
  return r.rows.map((o: OrderMitVorschau) => decryptOrder(o) as OrderMitVorschau).filter(Boolean);
}

export interface InventoryReservationExpirySummary {
  candidates: number;
  expired: number;
  skipped: number;
  failed: Array<{ orderId: string; error: string }>;
}

/**
 * Lässt ausschließlich öffentliche idempotente oder atomar vorbereitete
 * Telegram-Checkout-Reservations auslaufen, die providerfrei, unbezahlt und
 * pending sind. Jeder Kandidat wird in einer
 * eigenen Transaction erneut geprüft und gelockt; parallele Worker bleiben
 * dadurch exactly-once.
 */
export async function inventoryReservationsAblaufen(limit = 50): Promise<InventoryReservationExpirySummary> {
  const safeLimit = Math.max(1, Math.min(Math.floor(limit), 200));
  const candidates = await query<{ id: string }>(
    `SELECT o.id
       FROM sebo.orders o
      WHERE o.status = 'pending'
        AND (
          o.checkout_idempotency_key IS NOT NULL
          OR EXISTS (
            SELECT 1 FROM sebo.telegram_checkout_sessions t
             WHERE t.order_id = o.id AND t.status = 'pending'
          )
        )
        AND EXISTS (
          SELECT 1
            FROM sebo.inventory_reservations ir
           WHERE ir.order_id = o.id
             AND ir.status = 'active'
             AND ir.expires_at <= now()
        )
      ORDER BY o.erstellt_am ASC
      LIMIT $1`,
    [safeLimit],
  );

  const summary: InventoryReservationExpirySummary = {
    candidates: candidates.rows.length,
    expired: 0,
    skipped: 0,
    failed: [],
  };

  for (const candidate of candidates.rows) {
    try {
      const result = await withTransaction(async (client) => {
        // Immer zuerst die optionale Telegram-Session locken. Successful-Payment
        // claimt Session → Order in derselben Reihenfolge.
        const telegramSession = await client.query<{ id: string; status: string }>(
          `SELECT id, status
             FROM sebo.telegram_checkout_sessions
            WHERE order_id = $1
            FOR UPDATE`,
          [candidate.id],
        );
        const current = await client.query<{
          status: OrderStatus;
          checkout_idempotency_key: string | null;
          payment_status: string;
          payment_method: string | null;
          payment_reference: string | null;
          stripe_session_id: string | null;
          stripe_payment_intent: string | null;
          kaspi_payment_id: string | null;
          bezahlt_am: Date | null;
          anzahlung_bezahlt_am: Date | null;
        }>(
          `SELECT status, checkout_idempotency_key,
                  payment_status, payment_method, payment_reference,
                  stripe_session_id, stripe_payment_intent, kaspi_payment_id,
                  bezahlt_am, anzahlung_bezahlt_am
             FROM sebo.orders
            WHERE id = $1
            FOR UPDATE`,
          [candidate.id],
        );
        const order = current.rows[0];
        const telegramPending = telegramSession.rows[0]?.status === "pending";
        const telegramUnpaidClaim = telegramPending && order?.payment_method === "telegram_payments";
        if (!order || order.status !== "pending"
          || (order.checkout_idempotency_key === null && !telegramPending)) {
          return "skipped" as const;
        }
        const expiredReservation = await client.query<{ exists: boolean }>(
          `SELECT EXISTS (
             SELECT 1 FROM sebo.inventory_reservations
              WHERE order_id = $1 AND status = 'active' AND expires_at <= now()
           ) AS exists`,
          [candidate.id],
        );
        if (!expiredReservation.rows[0]?.exists) return "skipped" as const;

        const providerRecords = await client.query<{ exists: boolean }>(
          `SELECT EXISTS (
             SELECT 1 FROM sebo.payment_provider_records WHERE order_id = $1
           ) AS exists`,
          [candidate.id],
        );
        const paymentProtected = order.payment_status !== "unpaid"
          || (order.payment_method !== null && !telegramUnpaidClaim)
          || order.payment_reference !== null
          || order.stripe_session_id !== null
          || order.stripe_payment_intent !== null
          || order.kaspi_payment_id !== null
          || order.bezahlt_am !== null
          || order.anzahlung_bezahlt_am !== null
          || providerRecords.rows[0]?.exists === true;
        if (paymentProtected) return "skipped" as const;

        const reason = "Automatisch storniert: Inventory-Reservation abgelaufen";
        await inventoryReservationsFreigeben(client, candidate.id, reason, "expired");
        await client.query(
          `UPDATE sebo.orders
              SET status = 'cancelled',
                  storniert_am = now(),
                  storniert_grund = $2,
                  checkout_idempotency_key = NULL,
                  checkout_request_hash = NULL,
                  aktualisiert_am = now()
            WHERE id = $1 AND status = 'pending'`,
          [candidate.id, reason],
        );
        if (telegramPending) {
          await client.query(
            `UPDATE sebo.telegram_checkout_sessions
                SET status = 'expired', aktualisiert_am = now()
              WHERE id = $1 AND status = 'pending'`,
            [telegramSession.rows[0].id],
          );
        }
        return "expired" as const;
      });

      if (result === "expired") summary.expired += 1;
      else summary.skipped += 1;
    } catch (err) {
      summary.failed.push({
        orderId: candidate.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return summary;
}

// ---------------------------------------------------------------------------
// Cron: abgelaufene pending-Orders canceln
// ---------------------------------------------------------------------------
export async function staleOrdersCanceln(maxAlterStunden = 24): Promise<number> {
  const orders = await query<{ id: string }>(
    // Nur ganzzahlige Stunden — `$1::int` schneidet Dezimalstellen ab;
    // bisherige Aufrufer übergeben immer Integer.
    `SELECT id FROM sebo.orders
     WHERE status = 'pending'
       AND payment_method IS NULL
       AND stripe_session_id IS NULL
       AND erstellt_am < now() - make_interval(hours => $1::int)`,
    [maxAlterStunden]
  );
  // Pro Order isoliert stornieren — ein Einzelfehler darf nicht den ganzen
  // Cron-Lauf abbrechen (sonst bleiben alle folgenden Orders mit blockiertem
  // Einzelstück-Bestand hängen). Gibt die Anzahl TATSÄCHLICH stornierter zurück.
  let storniert = 0;
  for (const row of orders.rows) {
    try {
      if (await orderProviderfreiCancelnWennPending(
        row.id,
        "Automatisch storniert: providerfreie Zahlung nicht begonnen",
      )) {
        storniert++;
      }
    } catch (err) {
      console.error("[staleOrdersCanceln] Konnte Order nicht stornieren:", row.id, err);
    }
  }
  return storniert;
}
