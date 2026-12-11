import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { notifyOrderPlacedMock } = vi.hoisted(() => ({
  notifyOrderPlacedMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../cache/public-catalog", () => ({ revalidatePublicCatalogCache: vi.fn() }));
vi.mock("../notifications/customer-telegram", () => ({
  notifyOrderPlaced: notifyOrderPlacedMock,
  notifyOrderPaid: vi.fn().mockResolvedValue(undefined),
  notifyOrderShipped: vi.fn().mockResolvedValue(undefined),
  notifyOrderCancelled: vi.fn().mockResolvedValue(undefined),
}));

import { __setPoolForTesting } from "../db";
import { draftOrderErstellen, draftOrderStatusSetzen, draftOrderZuOrder } from "../db/draft-orders";
import { InventoryUnavailableError } from "../db/orders";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";

const ADDRESS = { strasse: "Draft 1", plz: "050000", ort: "Almaty", land: "KZ" };

async function draftFixture() {
  const pool = getTestPool()!;
  const customer = await pool.query<{ id: string }>(
    `INSERT INTO sebo.customers (email, vorname, customer_type)
     VALUES ('draft@test.kz', 'Draft', 'b2c') RETURNING id`,
  );
  const product = await pool.query<{ id: string }>(
    `INSERT INTO sebo.produkte
       (name, slug, beschreibung, preis, waehrung, lagerbestand, verkauft, aktiv, veroeffentlicht_am, artikel_code)
     VALUES ('Draft Product', 'draft-product', 'Test', 100, 'KZT', 2, false, true, now(), 'DRAFT-1')
     RETURNING id`,
  );
  const draft = await draftOrderErstellen({
    customer_id: customer.rows[0].id,
    customer_email: "draft@test.kz",
    customer_name: "Draft Customer",
    items: [{
      produkt_id: product.rows[0].id,
      produkt_name: "Draft Product",
      produkt_slug: "draft-product",
      menge: 1,
      einzelpreis_cents: 10_000,
      tax_rate: 12,
      tax_amount_cents: 1_071,
      tax_exempt: false,
    }],
    subtotal_cents: 10_000,
    tax_total_cents: 1_071,
    total_cents: 10_000,
    waehrung: "KZT",
    billing_address: ADDRESS,
    shipping_address: ADDRESS,
  });
  return { draftId: draft.id, productId: product.rows[0].id };
}

describe.skipIf(!testDbAvailable())("Draft→Order Konvertierung (Integration)", () => {
  beforeAll(async () => {
    await setupTestSchema();
    __setPoolForTesting(getTestPool());
  });
  afterAll(async () => {
    __setPoolForTesting(null);
    await teardownTestDb();
  });
  beforeEach(async () => {
    notifyOrderPlacedMock.mockClear();
    await getTestPool()!.query("TRUNCATE sebo.customers, sebo.produkte RESTART IDENTITY CASCADE");
  });

  it("gibt bei sequenziellem Retry dieselbe Order zurück und reserviert Bestand einmal", async () => {
    const fixture = await draftFixture();

    const first = await draftOrderZuOrder(fixture.draftId);
    const second = await draftOrderZuOrder(fixture.draftId);

    expect(second.id).toBe(first.id);
    const orders = await getTestPool()!.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM sebo.orders WHERE customer_email = 'draft@test.kz'`,
    );
    const reservations = await getTestPool()!.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM sebo.inventory_reservations WHERE order_id = $1`,
      [first.id],
    );
    const stock = await getTestPool()!.query<{ lagerbestand: number }>(
      `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`,
      [fixture.productId],
    );
    const draft = await getTestPool()!.query<{ status: string; converted_order_id: string | null }>(
      `SELECT status, converted_order_id FROM sebo.draft_orders WHERE id = $1`,
      [fixture.draftId],
    );

    expect(orders.rows[0].count).toBe(1);
    expect(reservations.rows[0].count).toBe(1);
    expect(stock.rows[0].lagerbestand).toBe(1);
    expect(draft.rows[0]).toEqual({ status: "converted", converted_order_id: first.id });
  });

  it("konvertiert zwei parallele Aufrufe genau einmal", async () => {
    const fixture = await draftFixture();

    const [first, second] = await Promise.all([
      draftOrderZuOrder(fixture.draftId),
      draftOrderZuOrder(fixture.draftId),
    ]);

    expect(second.id).toBe(first.id);
    const state = await getTestPool()!.query<{
      order_count: number; reservation_count: number; stock: number;
      status: string; converted_order_id: string | null;
    }>(
      `SELECT
         (SELECT count(*)::int FROM sebo.orders WHERE customer_email = 'draft@test.kz') AS order_count,
         (SELECT count(*)::int FROM sebo.inventory_reservations) AS reservation_count,
         (SELECT lagerbestand FROM sebo.produkte WHERE id = $2) AS stock,
         status,
         converted_order_id
       FROM sebo.draft_orders WHERE id = $1`,
      [fixture.draftId, fixture.productId],
    );
    expect(state.rows[0]).toEqual({
      order_count: 1,
      reservation_count: 1,
      stock: 1,
      status: "converted",
      converted_order_id: first.id,
    });
    await vi.waitFor(() => expect(notifyOrderPlacedMock).toHaveBeenCalledTimes(1));
  });

  it("verhindert stale Cancellation nach erfolgreicher Konvertierung", async () => {
    const fixture = await draftFixture();
    const order = await draftOrderZuOrder(fixture.draftId);

    await expect(draftOrderStatusSetzen(fixture.draftId, "cancelled"))
      .rejects.toThrow("Ungültiger Draft-Statusübergang");

    const state = await getTestPool()!.query<{
      status: string; converted_order_id: string | null; orders: number; reservations: number; stock: number;
    }>(
      `SELECT status, converted_order_id,
              (SELECT count(*)::int FROM sebo.orders) AS orders,
              (SELECT count(*)::int FROM sebo.inventory_reservations) AS reservations,
              (SELECT lagerbestand FROM sebo.produkte WHERE id = $2) AS stock
       FROM sebo.draft_orders WHERE id = $1`,
      [fixture.draftId, fixture.productId],
    );
    expect(state.rows[0]).toEqual({
      status: "converted",
      converted_order_id: order.id,
      orders: 1,
      reservations: 1,
      stock: 1,
    });
  });

  it("lehnt einen stornierten Draft ohne Seiteneffekte ab", async () => {
    const fixture = await draftFixture();
    await getTestPool()!.query(
      `UPDATE sebo.draft_orders SET status = 'cancelled' WHERE id = $1`,
      [fixture.draftId],
    );

    await expect(draftOrderZuOrder(fixture.draftId)).rejects.toThrow("Stornierter Draft");

    const state = await getTestPool()!.query<{ orders: number; reservations: number; stock: number }>(
      `SELECT
         (SELECT count(*)::int FROM sebo.orders) AS orders,
         (SELECT count(*)::int FROM sebo.inventory_reservations) AS reservations,
         (SELECT lagerbestand FROM sebo.produkte WHERE id = $1) AS stock`,
      [fixture.productId],
    );
    expect(state.rows[0]).toEqual({ orders: 0, reservations: 0, stock: 2 });
    expect(notifyOrderPlacedMock).not.toHaveBeenCalled();
  });

  it("rollt Order, Inventory und Draft-Link bei spätem Bestandsfehler gemeinsam zurück", async () => {
    const fixture = await draftFixture();
    await getTestPool()!.query(`UPDATE sebo.produkte SET lagerbestand = 1 WHERE id = $1`, [fixture.productId]);
    await getTestPool()!.query(
      `UPDATE sebo.draft_order_items SET menge = 2, zeile_total_cents = 20000 WHERE draft_order_id = $1`,
      [fixture.draftId],
    );

    await expect(draftOrderZuOrder(fixture.draftId)).rejects.toBeInstanceOf(InventoryUnavailableError);

    const state = await getTestPool()!.query<{
      orders: number; items: number; reservations: number; stock: number;
      status: string; converted_order_id: string | null;
    }>(
      `SELECT
         (SELECT count(*)::int FROM sebo.orders) AS orders,
         (SELECT count(*)::int FROM sebo.order_items) AS items,
         (SELECT count(*)::int FROM sebo.inventory_reservations) AS reservations,
         (SELECT lagerbestand FROM sebo.produkte WHERE id = $2) AS stock,
         status,
         converted_order_id
       FROM sebo.draft_orders WHERE id = $1`,
      [fixture.draftId, fixture.productId],
    );
    expect(state.rows[0]).toEqual({
      orders: 0,
      items: 0,
      reservations: 0,
      stock: 1,
      status: "open",
      converted_order_id: null,
    });
    expect(notifyOrderPlacedMock).not.toHaveBeenCalled();
  });

  it("überträgt Variant, Sales Channel, Shipping Option und Price List unverändert", async () => {
    const fixture = await draftFixture();
    const pool = getTestPool()!;
    const channel = await pool.query<{ id: string }>(
      `SELECT id FROM sebo.sales_channels WHERE handle = 'admin'`,
    );
    const priceList = await pool.query<{ id: string }>(
      `INSERT INTO sebo.price_lists (name, handle, typ, waehrung, sales_channel_id)
       VALUES ('Draft Price', 'draft-price', 'override', 'KZT', $1) RETURNING id`,
      [channel.rows[0].id],
    );
    const shipping = await pool.query<{ id: string }>(
      `INSERT INTO sebo.shipping_options (name, handle, preis_cents, waehrung, land, sales_channel_id)
       VALUES ('Draft Shipping', 'draft-shipping', 1500, 'KZT', 'KZ', $1) RETURNING id`,
      [channel.rows[0].id],
    );
    const variant = await pool.query<{ id: string }>(
      `INSERT INTO sebo.product_variants
         (produkt_id, title, sku, preis_cents, waehrung, inventory_quantity)
       VALUES ($1, 'Gold', 'DRAFT-GOLD', 10000, 'KZT', 2) RETURNING id`,
      [fixture.productId],
    );
    await pool.query(
      `UPDATE sebo.draft_orders
       SET sales_channel_id = $1, shipping_option_id = $2, price_list_id = $3
       WHERE id = $4`,
      [channel.rows[0].id, shipping.rows[0].id, priceList.rows[0].id, fixture.draftId],
    );
    await pool.query(
      `UPDATE sebo.draft_order_items SET variant_id = $1 WHERE draft_order_id = $2`,
      [variant.rows[0].id, fixture.draftId],
    );

    const order = await draftOrderZuOrder(fixture.draftId);

    const context = await pool.query<{
      sales_channel_id: string; shipping_option_id: string; price_list_id: string;
      item_variant_id: string; reservation_variant_id: string;
    }>(
      `SELECT o.sales_channel_id, o.shipping_option_id, o.price_list_id,
              oi.variant_id AS item_variant_id, ir.variant_id AS reservation_variant_id
       FROM sebo.orders o
       JOIN sebo.order_items oi ON oi.order_id = o.id
       JOIN sebo.inventory_reservations ir ON ir.order_id = o.id
       WHERE o.id = $1`,
      [order.id],
    );
    expect(context.rows[0]).toEqual({
      sales_channel_id: channel.rows[0].id,
      shipping_option_id: shipping.rows[0].id,
      price_list_id: priceList.rows[0].id,
      item_variant_id: variant.rows[0].id,
      reservation_variant_id: variant.rows[0].id,
    });
  });
});
