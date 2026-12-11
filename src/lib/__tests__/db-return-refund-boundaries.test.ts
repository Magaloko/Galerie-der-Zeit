import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const paymentProviderRecordMock = vi.hoisted(() => vi.fn().mockResolvedValue("provider-record"));

vi.mock("../db/order-payment", async () => {
  const actual = await vi.importActual<typeof import("../db/order-payment")>("../db/order-payment");
  return { ...actual, paymentProviderRecordErstellen: paymentProviderRecordMock };
});
vi.mock("../cache/public-catalog", () => ({ revalidatePublicCatalogCache: vi.fn() }));
vi.mock("../notifications/customer-telegram", () => ({ notifyOrderPlaced: vi.fn().mockResolvedValue(undefined) }));

import { __setPoolForTesting } from "../db";
import {
  refundRecordErzeugen as refundRecordErzeugenDb,
  returnRequestEmpfangen,
  returnRequestErzeugen,
  returnRequestStatusSetzen,
} from "../db/fulfillment";
import { orderErstellen } from "../db/orders";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";

const ADDRESS = { strasse: "Return 1", plz: "050000", ort: "Almaty", land: "KZ" };
let refundOperation = 0;
let fixtureSequence = 0;

function refund(
  input: Omit<Parameters<typeof refundRecordErzeugenDb>[0], "idempotencyKey"> & { idempotencyKey?: string },
) {
  return refundRecordErzeugenDb({
    ...input,
    idempotencyKey: input.idempotencyKey ?? `test-refund:${++refundOperation}`,
  });
}

async function orderFixture(status: "pending" | "paid" | "fulfilled" | "completed" = "fulfilled") {
  const pool = getTestPool()!;
  const suffix = ++fixtureSequence;
  const customer = await pool.query<{ id: string }>(
    `INSERT INTO sebo.customers (email, vorname, nachname, billing_address, shipping_address)
     VALUES ($2, 'Return', 'Test', $1::jsonb, $1::jsonb) RETURNING id`,
    [JSON.stringify(ADDRESS), `return-${suffix}@test.kz`],
  );
  const product = await pool.query<{ id: string }>(
    `INSERT INTO sebo.produkte (name, slug, preis, lagerbestand, aktiv, b2c_mode)
     VALUES ('Return Product', $1, 50, 10, true, 'visible') RETURNING id`,
    [`return-product-${suffix}`],
  );
  const order = await orderErstellen({
    customer_id: customer.rows[0].id,
    customer_email: `return-${suffix}@test.kz`,
    customer_name: "Return Test",
    customer_type: "b2c",
    items: [{
      produkt_id: product.rows[0].id,
      produkt_name: "Return Product",
      menge: 2,
      einzelpreis_cents: 5000,
      tax_rate: 0,
      tax_amount_cents: 0,
      tax_exempt: false,
    }],
    subtotal_cents: 10000,
    versand_cents: 0,
    tax_total_cents: 0,
    rabatt_cents: 0,
    total_cents: 10000,
    waehrung: "KZT",
    billing_address: ADDRESS,
    shipping_address: ADDRESS,
  });
  await pool.query(
    `UPDATE sebo.orders
     SET status = $2::text,
         payment_status = CASE WHEN $2::text = 'pending' THEN 'pending' ELSE 'paid' END
     WHERE id = $1`,
    [order.id, status],
  );
  const orderItem = await pool.query<{ id: string }>(
    `SELECT id FROM sebo.order_items WHERE order_id = $1`,
    [order.id],
  );
  return { orderId: order.id, productId: product.rows[0].id, orderItemId: orderItem.rows[0].id };
}

describe.skipIf(!testDbAvailable())("Return-/Refund-Grenzen (Integration)", () => {
  beforeAll(async () => {
    await setupTestSchema();
    __setPoolForTesting(getTestPool());
  });

  beforeEach(async () => {
    refundOperation = 0;
    fixtureSequence = 0;
    paymentProviderRecordMock.mockClear();
    const pool = getTestPool()!;
    await pool.query(`
      TRUNCATE sebo.payment_provider_records, sebo.refund_records, sebo.restock_records,
               sebo.return_request_items, sebo.return_requests, sebo.fulfillment_items,
               sebo.fulfillments, sebo.inventory_reservations, sebo.order_items,
               sebo.orders, sebo.inventory_levels, sebo.product_variants,
               sebo.produkte, sebo.customers RESTART IDENTITY CASCADE
    `);
  });

  afterAll(async () => {
    __setPoolForTesting(null);
    await teardownTestDb();
  });

  it("lehnt Returns für unbezahlte Orders ab", async () => {
    const fixture = await orderFixture("pending");

    await expect(returnRequestErzeugen({ orderId: fixture.orderId }))
      .rejects.toThrow("nicht returnfähig");

    const count = await getTestPool()!.query<{ count: number }>(`SELECT count(*)::int AS count FROM sebo.return_requests`);
    expect(count.rows[0].count).toBe(0);
  });

  it("beansprucht bei parallelen Full-Return-Aufrufen jede gekaufte Menge höchstens einmal", async () => {
    const fixture = await orderFixture();

    const results = await Promise.allSettled([
      returnRequestErzeugen({ orderId: fixture.orderId, reason: "A" }),
      returnRequestErzeugen({ orderId: fixture.orderId, reason: "B" }),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    const state = await getTestPool()!.query<{ requests: number; quantity: number; refund_cents: number }>(
      `SELECT
         (SELECT count(*)::int FROM sebo.return_requests) AS requests,
         COALESCE(SUM(quantity), 0)::int AS quantity,
         COALESCE(SUM(refund_cents), 0)::int AS refund_cents
       FROM sebo.return_request_items`,
    );
    expect(state.rows[0]).toEqual({ requests: 1, quantity: 2, refund_cents: 10000 });
  });

  it("bildet Teilmengen ab und gibt cancelled Mengenbudget operativ frei", async () => {
    const fixture = await orderFixture();
    const first = await returnRequestErzeugen({
      orderId: fixture.orderId,
      items: [{ orderItemId: fixture.orderItemId, quantity: 1 }],
      refundCents: 5000,
    });
    await returnRequestStatusSetzen({ returnId: first, status: "cancelled" });

    const second = await returnRequestErzeugen({
      orderId: fixture.orderId,
      items: [{ orderItemId: fixture.orderItemId, quantity: 2 }],
      refundCents: 10000,
    });
    const state = await getTestPool()!.query<{
      cancelled_quantity: number;
      active_quantity: number;
      active_refund_cents: number;
    }>(
      `SELECT
         COALESCE(SUM(ri.quantity) FILTER (WHERE rr.status = 'cancelled'), 0)::int AS cancelled_quantity,
         COALESCE(SUM(ri.quantity) FILTER (WHERE rr.status NOT IN ('cancelled','rejected')), 0)::int AS active_quantity,
         COALESCE(SUM(ri.refund_cents) FILTER (WHERE rr.status NOT IN ('cancelled','rejected')), 0)::int AS active_refund_cents
       FROM sebo.return_request_items ri
       JOIN sebo.return_requests rr ON rr.id = ri.return_request_id
       WHERE rr.order_id = $1`,
      [fixture.orderId],
    );
    expect(second).not.toBe(first);
    expect(state.rows[0]).toEqual({ cancelled_quantity: 1, active_quantity: 2, active_refund_cents: 10000 });
  });

  it("lehnt einen geplanten Refund oberhalb des Return-Warenwerts ab", async () => {
    const fixture = await orderFixture();

    await expect(returnRequestErzeugen({ orderId: fixture.orderId, refundCents: 10001 }))
      .rejects.toThrow("Refund-Plan überschreitet");

    const count = await getTestPool()!.query<{ count: number }>(`SELECT count(*)::int AS count FROM sebo.return_requests`);
    expect(count.rows[0].count).toBe(0);
  });

  it("erlaubt Refund erst nach Receive und begrenzt parallele Teilrefunds kumulativ", async () => {
    const fixture = await orderFixture();
    const returnId = await returnRequestErzeugen({ orderId: fixture.orderId, refundCents: 10000 });

    await expect(refund({ returnId, amountCents: 1000, providerReference: "before-receive" }))
      .rejects.toThrow("erst nach Wareneingang");

    await returnRequestEmpfangen({ returnId, restock: false });
    const parallel = await Promise.allSettled([
      refund({ returnId, amountCents: 6000, providerReference: "refund-a" }),
      refund({ returnId, amountCents: 6000, providerReference: "refund-b" }),
    ]);
    expect(parallel.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(parallel.filter((result) => result.status === "rejected")).toHaveLength(1);

    const partial = await getTestPool()!.query<{
      refunded_cents: number; return_status: string; order_status: string; payment_status: string;
    }>(
      `SELECT
         (SELECT COALESCE(SUM(amount_cents),0)::int FROM sebo.refund_records WHERE status = 'succeeded') AS refunded_cents,
         rr.status AS return_status, o.status AS order_status, o.payment_status
       FROM sebo.return_requests rr JOIN sebo.orders o ON o.id = rr.order_id WHERE rr.id = $1`,
      [returnId],
    );
    expect(partial.rows[0]).toEqual({
      refunded_cents: 6000,
      return_status: "received",
      order_status: "fulfilled",
      payment_status: "partial",
    });
    const cockpitPartial = await getTestPool()!.query<{ amount_cents: number }>(
      `SELECT amount_cents FROM sebo.order_operations_cockpit WHERE operation_id = $1`,
      [`refund-followup:${returnId}`],
    );
    expect(cockpitPartial.rows[0]?.amount_cents).toBe(4000);

    await refund({ returnId, amountCents: 4000, providerReference: "refund-final" });
    const final = await getTestPool()!.query<{
      refunded_cents: number; return_status: string; order_status: string; payment_status: string;
    }>(
      `SELECT
         (SELECT COALESCE(SUM(amount_cents),0)::int FROM sebo.refund_records WHERE status = 'succeeded') AS refunded_cents,
         rr.status AS return_status, o.status AS order_status, o.payment_status
       FROM sebo.return_requests rr JOIN sebo.orders o ON o.id = rr.order_id WHERE rr.id = $1`,
      [returnId],
    );
    expect(final.rows[0]).toEqual({
      refunded_cents: 10000,
      return_status: "refunded",
      order_status: "refunded",
      payment_status: "refunded",
    });
    const cockpitFinal = await getTestPool()!.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM sebo.order_operations_cockpit WHERE operation_id = $1`,
      [`refund-followup:${returnId}`],
    );
    expect(cockpitFinal.rows[0].count).toBe(0);
  });

  it("lehnt Refund bei unerklärtem terminalem Order-Refundstatus ab", async () => {
    const fixture = await orderFixture();
    const returnId = await returnRequestErzeugen({ orderId: fixture.orderId, refundCents: 10000 });
    await returnRequestEmpfangen({ returnId, restock: false });
    await getTestPool()!.query(
      `UPDATE sebo.orders SET status = 'refunded', payment_status = 'refunded' WHERE id = $1`,
      [fixture.orderId],
    );

    await expect(refund({
      returnId,
      amountCents: 10000,
      provider: "manual",
      providerReference: "unexplained-terminal",
    })).rejects.toThrow("Refund-Ledger ist unvollständig");

    const count = await getTestPool()!.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM sebo.refund_records`,
    );
    expect(count.rows[0].count).toBe(0);
  });

  it("gibt beim Provider-Referenz-Replay denselben Refund-Record zurück", async () => {
    const fixture = await orderFixture();
    const returnId = await returnRequestErzeugen({ orderId: fixture.orderId, refundCents: 10000 });
    await returnRequestEmpfangen({ returnId, restock: false });

    const first = await refund({ returnId, amountCents: 10000, provider: "manual", providerReference: "same-ref" });
    const second = await refund({ returnId, amountCents: 10000, provider: "manual", providerReference: "same-ref" });

    expect(second.refundId).toBe(first.refundId);
    const count = await getTestPool()!.query<{ count: number; amount: number }>(
      `SELECT count(*)::int AS count, COALESCE(SUM(amount_cents),0)::int AS amount FROM sebo.refund_records`,
    );
    expect(count.rows[0]).toEqual({ count: 1, amount: 10000 });
    expect(paymentProviderRecordMock).toHaveBeenCalledTimes(2);
  });

  it("lehnt dieselbe Provider-Referenz mit abweichendem Betrag ab", async () => {
    const fixture = await orderFixture();
    const returnId = await returnRequestErzeugen({ orderId: fixture.orderId, refundCents: 10000 });
    await returnRequestEmpfangen({ returnId, restock: false });
    await refund({ returnId, amountCents: 4000, provider: "manual", providerReference: "conflict-ref" });

    await expect(refund({
      returnId,
      amountCents: 3000,
      provider: "manual",
      providerReference: "conflict-ref",
    })).rejects.toThrow("abweichenden Daten");

    const sum = await getTestPool()!.query<{ count: number; amount: number }>(
      `SELECT count(*)::int AS count, COALESCE(SUM(amount_cents),0)::int AS amount FROM sebo.refund_records`,
    );
    expect(sum.rows[0]).toEqual({ count: 1, amount: 4000 });
  });

  it("recoveriert einen Crash nach Refund-Commit ohne doppelten Refund", async () => {
    const fixture = await orderFixture();
    const returnId = await returnRequestErzeugen({ orderId: fixture.orderId, refundCents: 10000 });
    await returnRequestEmpfangen({ returnId, restock: false });
    paymentProviderRecordMock.mockRejectedValueOnce(new Error("provider-ledger unavailable"));

    await expect(refund({
      returnId,
      amountCents: 10000,
      provider: "manual",
      providerReference: "crash-ref",
    })).rejects.toThrow("provider-ledger unavailable");

    const retry = await refund({
      returnId,
      amountCents: 10000,
      provider: "manual",
      providerReference: "crash-ref",
    });
    const state = await getTestPool()!.query<{ id: string; count: number; amount: number }>(
      `SELECT MIN(id::text) AS id, count(*)::int AS count,
              COALESCE(SUM(amount_cents),0)::int AS amount
       FROM sebo.refund_records`,
    );
    expect(state.rows[0]).toEqual({ id: retry.refundId, count: 1, amount: 10000 });
    expect(paymentProviderRecordMock).toHaveBeenCalledTimes(2);
  });

  it("recoveriert einen referenzlosen Post-Commit-Crash per Operation-Key", async () => {
    const fixture = await orderFixture();
    const returnId = await returnRequestErzeugen({ orderId: fixture.orderId, refundCents: 10000 });
    await returnRequestEmpfangen({ returnId, restock: false });
    paymentProviderRecordMock.mockRejectedValueOnce(new Error("provider-ledger unavailable"));
    const operationKey = "manual-no-reference-retry";

    await expect(refund({
      returnId,
      amountCents: 4000,
      provider: "manual",
      providerReference: null,
      idempotencyKey: operationKey,
    })).rejects.toThrow("provider-ledger unavailable");
    const retry = await refund({
      returnId,
      amountCents: 4000,
      provider: "manual",
      providerReference: null,
      idempotencyKey: operationKey,
    });

    const state = await getTestPool()!.query<{ id: string; count: number; amount: number }>(
      `SELECT MIN(id::text) AS id, count(*)::int AS count,
              COALESCE(SUM(amount_cents),0)::int AS amount
       FROM sebo.refund_records`,
    );
    expect(state.rows[0]).toEqual({ id: retry.refundId, count: 1, amount: 4000 });
  });

  it("erzwingt Provider-Referenzen global über verschiedene Orders", async () => {
    const firstFixture = await orderFixture();
    const secondFixture = await orderFixture();
    const firstReturn = await returnRequestErzeugen({ orderId: firstFixture.orderId, refundCents: 10000 });
    const secondReturn = await returnRequestErzeugen({ orderId: secondFixture.orderId, refundCents: 10000 });
    await returnRequestEmpfangen({ returnId: firstReturn, restock: false });
    await returnRequestEmpfangen({ returnId: secondReturn, restock: false });

    const results = await Promise.allSettled([
      refund({ returnId: firstReturn, amountCents: 10000, provider: "manual", providerReference: "global-ref" }),
      refund({ returnId: secondReturn, amountCents: 10000, provider: "MANUAL", providerReference: "global-ref" }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    const count = await getTestPool()!.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM sebo.refund_records WHERE provider_reference = 'global-ref'`,
    );
    expect(count.rows[0].count).toBe(1);
  });

  it("erlaubt Deferred-Restock nach vollständigem Refund ohne Statusverlust", async () => {
    const fixture = await orderFixture();
    const returnId = await returnRequestErzeugen({ orderId: fixture.orderId, refundCents: 10000 });
    await returnRequestEmpfangen({ returnId, restock: false });
    await refund({ returnId, amountCents: 10000, idempotencyKey: "refund-before-restock" });

    const restock = await returnRequestEmpfangen({ returnId, restock: true });
    const state = await getTestPool()!.query<{
      status: string;
      restocked_at: string | null;
      stock: number;
      restock_count: number;
    }>(
      `SELECT rr.status, rr.restocked_at::text,
              (SELECT lagerbestand FROM sebo.produkte WHERE id = $2)::int AS stock,
              (SELECT count(*)::int FROM sebo.restock_records WHERE return_request_id = rr.id) AS restock_count
       FROM sebo.return_requests rr WHERE rr.id = $1`,
      [returnId, fixture.productId],
    );
    expect(restock.restockedQuantity).toBe(2);
    expect(state.rows[0]).toMatchObject({ status: "refunded", stock: 10, restock_count: 1 });
    expect(state.rows[0].restocked_at).not.toBeNull();
  });
});
