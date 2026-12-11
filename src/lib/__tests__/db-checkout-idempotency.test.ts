import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { __setPoolForTesting } from "../db";
import {
  CheckoutIdempotencyConflictError,
  orderByCheckoutIdempotency,
  orderCanceln,
  orderCancelnWennPending,
  orderCheckoutIdempotencyFreigeben,
  orderAlsBezahltMarkierenWennPending,
  orderPendingCancelnUndIdempotencyFreigeben,
  orderStripePaymentIntentVerknuepfenWennFrei,
  orderStripeSessionVerknuepfenWennFrei,
  orderStatusUpdate,
  staleOrdersCanceln,
  orderErstellenIdempotent,
} from "../db/orders";
import {
  orderKaspiCreateReservieren,
  orderKaspiProviderReferenzBindenWennRecoverbar,
  orderPaymentMethodClaimen,
  orderPaymentReconciliationRecorden,
  orderStripeRefundRecorden,
  orderSetPaymentMethod,
  orderSetPaymentStatus,
} from "../db/order-payment";
import { paidEffectComplete, paidEffectReserve } from "../db/paid-effects";
import { paymentProviderSummary } from "../db/payment-provider-records";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import type { Address } from "@/types/commerce";

const ADDR: Address = { strasse: "ул. Достык 1", plz: "050000", ort: "Алматы", land: "KZ" };
let seq = 0;

async function neuesProdukt(): Promise<string> {
  const result = await getTestPool()!.query<{ id: string }>(
    `INSERT INTO sebo.produkte (name, slug, preis, lagerbestand, aktiv, b2c_mode, veroeffentlicht_am)
     VALUES ('Idempotenz-Unikat', $1, 100000, 1, true, 'visible', now())
     RETURNING id`,
    [`idempotenz-unikat-${++seq}`],
  );
  return result.rows[0].id;
}

function orderInput(produktId: string, key: string, hash: string) {
  return {
    checkout_idempotency_key: key,
    checkout_request_hash: hash,
    customer_email: "retry@test.kz",
    items: [{
      produkt_id: produktId,
      produkt_name: "Idempotenz-Unikat",
      menge: 1,
      einzelpreis_cents: 100000,
      tax_rate: 12,
      tax_amount_cents: 10714,
      tax_exempt: false,
    }],
    subtotal_cents: 100000,
    tax_total_cents: 10714,
    total_cents: 100000,
    billing_address: ADDR,
    shipping_address: ADDR,
    customer_type: "b2c",
  };
}

describe.skipIf(!testDbAvailable())("db/orderErstellenIdempotent", () => {
  beforeAll(async () => {
    await setupTestSchema();
    __setPoolForTesting(getTestPool());
  });

  afterAll(async () => {
    __setPoolForTesting(null);
    await teardownTestDb();
  });

  beforeEach(async () => {
    await getTestPool()!.query(
      `TRUNCATE sebo.stock_movements, sebo.inventory_reservations,
                sebo.order_items, sebo.orders, sebo.produkte RESTART IDENTITY CASCADE`,
    );
  });

  it("gibt bei sequenziellem Retry dieselbe Order zurück und reserviert Bestand genau einmal", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const input = orderInput(produktId, "550e8400-e29b-41d4-a716-446655440001", "a".repeat(64));

    const first = await orderErstellenIdempotent(input);
    const retry = await orderErstellenIdempotent(input);

    expect(first.created).toBe(true);
    expect(retry.created).toBe(false);
    expect(retry.order.id).toBe(first.order.id);

    const orders = await pool.query<{ count: number }>("SELECT COUNT(*)::int AS count FROM sebo.orders");
    const movements = await pool.query<{ count: number }>("SELECT COUNT(*)::int AS count FROM sebo.stock_movements");
    const reservations = await pool.query<{ count: number }>("SELECT COUNT(*)::int AS count FROM sebo.inventory_reservations");
    const product = await pool.query<{ lagerbestand: number }>("SELECT lagerbestand FROM sebo.produkte WHERE id = $1", [produktId]);

    expect(orders.rows[0].count).toBe(1);
    expect(movements.rows[0].count).toBe(1);
    expect(reservations.rows[0].count).toBe(1);
    expect(product.rows[0].lagerbestand).toBe(0);
  });

  it("führt zwei parallele gleiche Requests auf genau eine Order zusammen", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const input = orderInput(produktId, "550e8400-e29b-41d4-a716-446655440002", "b".repeat(64));

    const [a, b] = await Promise.all([
      orderErstellenIdempotent(input),
      orderErstellenIdempotent(input),
    ]);

    expect(a.order.id).toBe(b.order.id);
    expect([a.created, b.created].sort()).toEqual([false, true]);

    const orders = await pool.query<{ count: number }>("SELECT COUNT(*)::int AS count FROM sebo.orders");
    const movements = await pool.query<{ count: number }>("SELECT COUNT(*)::int AS count FROM sebo.stock_movements");
    expect(orders.rows[0].count).toBe(1);
    expect(movements.rows[0].count).toBe(1);
  });

  it("findet einen frühen Replay vor erneuter Bestandsvalidierung", async () => {
    const produktId = await neuesProdukt();
    const key = "550e8400-e29b-41d4-a716-446655440003";
    const hash = "e".repeat(64);
    const created = await orderErstellenIdempotent(orderInput(produktId, key, hash));

    const replay = await orderByCheckoutIdempotency(key, hash);

    expect(replay?.id).toBe(created.order.id);
  });

  it("gibt den Key nach Stornierung frei und erlaubt einen sauberen Retry", async () => {
    const produktId = await neuesProdukt();
    const input = orderInput(produktId, "550e8400-e29b-41d4-a716-446655440004", "f".repeat(64));
    const first = await orderErstellenIdempotent(input);

    await orderCanceln(first.order.id, "Provider-Fehler");
    const released = await orderCheckoutIdempotencyFreigeben(
      first.order.id,
      input.checkout_idempotency_key,
    );
    const retry = await orderErstellenIdempotent(input);

    expect(released).toBe(true);
    expect(retry.created).toBe(true);
    expect(retry.order.id).not.toBe(first.order.id);
  });

  it("gibt den Key einer noch pending Order nicht frei", async () => {
    const produktId = await neuesProdukt();
    const input = orderInput(produktId, "550e8400-e29b-41d4-a716-446655440005", "1".repeat(64));
    const first = await orderErstellenIdempotent(input);

    expect(await orderCheckoutIdempotencyFreigeben(
      first.order.id,
      input.checkout_idempotency_key,
    )).toBe(false);
    expect((await orderByCheckoutIdempotency(
      input.checkout_idempotency_key,
      input.checkout_request_hash,
    ))?.id).toBe(first.order.id);
  });

  it("storniert und löst den Key atomar nur solange die Order pending ist", async () => {
    const produktId = await neuesProdukt();
    const key = "550e8400-e29b-41d4-a716-446655440007";
    const input = orderInput(produktId, key, "7".repeat(64));
    const created = await orderErstellenIdempotent(input);

    expect(await orderPendingCancelnUndIdempotencyFreigeben(
      created.order.id,
      key,
      "Stripe-Session bestätigt abgelaufen",
    )).toBe(true);
    expect(await orderByCheckoutIdempotency(key, input.checkout_request_hash)).toBeNull();

    const pool = getTestPool()!;
    const status = await pool.query<{ status: string }>(
      `SELECT status FROM sebo.orders WHERE id = $1`,
      [created.order.id],
    );
    expect(status.rows[0]?.status).toBe("cancelled");
  });

  it("storniert eine zwischenzeitlich bezahlte Order nicht im Provider-Recovery-Pfad", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const key = "550e8400-e29b-41d4-a716-446655440008";
    const input = orderInput(produktId, key, "8".repeat(64));
    const created = await orderErstellenIdempotent(input);
    await pool.query(`UPDATE sebo.orders SET status = 'paid' WHERE id = $1`, [created.order.id]);

    expect(await orderPendingCancelnUndIdempotencyFreigeben(
      created.order.id,
      key,
      "darf nicht stornieren",
    )).toBe(false);
    expect((await orderByCheckoutIdempotency(key, input.checkout_request_hash))?.status).toBe("paid");
  });

  it("storniert eine Legacy-Order ohne Idempotency-Key über den Pending-CAS", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const input = orderInput(
      produktId,
      "123e4567-e89b-42d3-a456-426614174008",
      "8".repeat(64),
    );
    const { order } = await orderErstellenIdempotent(input);
    await pool.query(
      `UPDATE sebo.orders
       SET checkout_idempotency_key = NULL, checkout_request_hash = NULL
       WHERE id = $1`,
      [order.id],
    );

    await expect(orderCancelnWennPending(order.id, "Provider abgelaufen")).resolves.toBe(true);
    const state = await pool.query<{ status: string; storniert_grund: string | null; lagerbestand: number }>(
      `SELECT o.status, o.storniert_grund, p.lagerbestand
       FROM sebo.orders o
       JOIN sebo.produkte p ON p.id = $2
       WHERE o.id = $1`,
      [order.id, produktId],
    );
    expect(state.rows[0]).toMatchObject({
      status: "cancelled",
      storniert_grund: "Provider abgelaufen",
      lagerbestand: 1,
    });
  });

  it("restockt eine bereits erfüllte Reservation nicht über den Legacy-Fallback", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(orderInput(
      produktId,
      crypto.randomUUID(),
      "8".repeat(64),
    ));
    await pool.query(
      `UPDATE sebo.inventory_reservations
          SET status = 'fulfilled'
        WHERE order_id = $1`,
      [created.order.id],
    );

    await orderCanceln(created.order.id, "fulfilled-reservation-regression");

    const stock = await pool.query<{ lagerbestand: number }>(
      `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`,
      [produktId],
    );
    expect(stock.rows[0]?.lagerbestand).toBe(0);
  });

  it("lehnt einen rückwärts gerichteten Paid-zu-Pending-Statuswechsel ab", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(orderInput(
      produktId,
      crypto.randomUUID(),
      "7".repeat(64),
    ));
    await pool.query(
      `UPDATE sebo.orders SET status = 'paid', payment_status = 'paid' WHERE id = $1`,
      [created.order.id],
    );

    await expect(orderStatusUpdate(created.order.id, "pending")).rejects.toThrow(/Statusübergang/);
    const status = await pool.query<{ status: string }>(
      `SELECT status FROM sebo.orders WHERE id = $1`,
      [created.order.id],
    );
    expect(status.rows[0]?.status).toBe("paid");
  });

  it("storniert pending Orders mit bereits bezahltem Paymentstatus niemals", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(orderInput(
      produktId,
      crypto.randomUUID(),
      "8".repeat(64),
    ));
    await pool.query(
      `UPDATE sebo.orders SET payment_status = 'paid' WHERE id = $1`,
      [created.order.id],
    );

    await expect(orderCanceln(created.order.id, "darf nicht")).rejects.toThrow(/Refund-Workflow/);
    const stock = await pool.query<{ lagerbestand: number }>(
      `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`,
      [produktId],
    );
    expect(stock.rows[0]?.lagerbestand).toBe(0);
  });

  it("blockiert Cancel einer bezahlten Order ohne Refund und Restock", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(
      orderInput(
        produktId,
        "550e8400-e29b-41d4-a716-446655440099",
        "9".repeat(64),
      ),
    );
    expect(await orderAlsBezahltMarkierenWennPending(created.order.id, "pi-paid-cancel")).toBe("transitioned");
    expect(await orderSetPaymentStatus(created.order.id, "paid", { stripe_payment_intent: "pi-paid-cancel" })).toBe(true);

    await expect(orderCanceln(created.order.id, "darf nicht")).rejects.toThrow("nicht stornierbar");

    const state = await pool.query<{ status: string; payment_status: string }>(
      `SELECT status, payment_status FROM sebo.orders WHERE id = $1`,
      [created.order.id],
    );
    expect(state.rows[0]).toMatchObject({ status: "paid", payment_status: "paid" });
    const stock = await pool.query<{ lagerbestand: number }>(
      `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`,
      [produktId],
    );
    expect(stock.rows[0].lagerbestand).toBe(0);
  });

  it("blockiert manuellen Cancel bei aktiver Providerzahlung bis terminal Failed", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(orderInput(
      produktId,
      crypto.randomUUID(),
      "8".repeat(64),
    ));
    expect(await orderPaymentMethodClaimen(created.order.id, "stripe_card")).toBe(true);
    expect(await orderSetPaymentMethod(created.order.id, {
      method: "stripe_card",
      status: "pending",
    })).toBe(true);

    await expect(orderCanceln(created.order.id, "Admin-Cancel")).rejects.toThrow(
      "Aktive Providerzahlung",
    );
    let state = await pool.query<{ status: string; lagerbestand: number }>(
      `SELECT o.status, p.lagerbestand
       FROM sebo.orders o
       JOIN sebo.produkte p ON p.id = $2
       WHERE o.id = $1`,
      [created.order.id, produktId],
    );
    expect(state.rows[0]).toEqual({ status: "pending", lagerbestand: 0 });

    expect(await orderSetPaymentStatus(created.order.id, "failed")).toBe(true);
    await orderCanceln(created.order.id, "Provider terminal fehlgeschlagen");
    state = await pool.query<{ status: string; lagerbestand: number }>(
      `SELECT o.status, p.lagerbestand
       FROM sebo.orders o
       JOIN sebo.produkte p ON p.id = $2
       WHERE o.id = $1`,
      [created.order.id, produktId],
    );
    expect(state.rows[0]).toEqual({ status: "cancelled", lagerbestand: 1 });
  });

  it("storniert alte Orders nur ohne Provider-Claim", async () => {
    const pool = getTestPool()!;
    const providerfreiProduktId = await neuesProdukt();
    const providerAktivProduktId = await neuesProdukt();
    const providerfrei = await orderErstellenIdempotent(orderInput(
      providerfreiProduktId,
      crypto.randomUUID(),
      "4".repeat(64),
    ));
    const providerAktiv = await orderErstellenIdempotent(orderInput(
      providerAktivProduktId,
      crypto.randomUUID(),
      "5".repeat(64),
    ));
    expect(await orderPaymentMethodClaimen(providerAktiv.order.id, "stripe_card")).toBe(true);
    await pool.query(
      `UPDATE sebo.orders SET erstellt_am = now() - interval '48 hours' WHERE id = ANY($1::uuid[])`,
      [[providerfrei.order.id, providerAktiv.order.id]],
    );

    expect(await staleOrdersCanceln(24)).toBe(1);
    const states = await pool.query<{ id: string; status: string }>(
      `SELECT id, status FROM sebo.orders WHERE id = ANY($1::uuid[]) ORDER BY id`,
      [[providerfrei.order.id, providerAktiv.order.id]],
    );
    expect(new Map(states.rows.map(row => [row.id, row.status]))).toEqual(new Map([
      [providerfrei.order.id, "cancelled"],
      [providerAktiv.order.id, "pending"],
    ]));
    const stocks = await pool.query<{ id: string; lagerbestand: number }>(
      `SELECT id, lagerbestand FROM sebo.produkte WHERE id = ANY($1::uuid[])`,
      [[providerfreiProduktId, providerAktivProduktId]],
    );
    expect(new Map(stocks.rows.map(row => [row.id, row.lagerbestand]))).toEqual(new Map([
      [providerfreiProduktId, 1],
      [providerAktivProduktId, 0],
    ]));
  });

  it("lässt bei parallelen Zahlungsarten exakt einen Provider gewinnen", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const input = orderInput(
      produktId,
      "123e4567-e89b-42d3-a456-426614174009",
      "9".repeat(64),
    );
    const { order } = await orderErstellenIdempotent(input);

    const [stripeWon, bankWon] = await Promise.all([
      orderPaymentMethodClaimen(order.id, "stripe_card"),
      orderPaymentMethodClaimen(order.id, "bank_transfer"),
    ]);
    expect(Number(stripeWon) + Number(bankWon)).toBe(1);

    const winner = stripeWon ? "stripe_card" : "bank_transfer";
    const loser = stripeWon ? "bank_transfer" : "stripe_card";
    await expect(orderPaymentMethodClaimen(order.id, winner)).resolves.toBe(true);
    await expect(orderPaymentMethodClaimen(order.id, loser)).resolves.toBe(false);

    const state = await pool.query<{ payment_method: string }>(
      `SELECT payment_method FROM sebo.orders WHERE id = $1`,
      [order.id],
    );
    expect(state.rows[0].payment_method).toBe(winner);
  });

  it("reserviert Kaspi-Create pro Order exakt einmal und replayt das Ergebnis", async () => {
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(orderInput(
      produktId,
      crypto.randomUUID(),
      "6".repeat(64),
    ));
    expect(await orderPaymentMethodClaimen(created.order.id, "kaspi")).toBe(true);

    const attempts = await Promise.all([
      orderKaspiCreateReservieren(created.order.id),
      orderKaspiCreateReservieren(created.order.id),
    ]);
    expect(attempts.filter(attempt => attempt.state === "started")).toHaveLength(1);
    expect(attempts.filter(attempt => attempt.state === "processing")).toHaveLength(1);

    expect(await orderKaspiProviderReferenzBindenWennRecoverbar(
      created.order.id,
      "kaspi-order-1",
      "https://pay.kaspi.test/order-1",
    )).toBe(true);
    expect(await orderKaspiCreateReservieren(created.order.id)).toEqual({
      state: "processing",
      paymentUrl: "https://pay.kaspi.test/order-1",
    });
  });

  it("bindet dieselbe Kaspi-Providerreferenz global an exakt eine Order", async () => {
    const pool = getTestPool()!;
    const firstProduktId = await neuesProdukt();
    const secondProduktId = await neuesProdukt();
    const first = await orderErstellenIdempotent(orderInput(
      firstProduktId,
      crypto.randomUUID(),
      "a".repeat(64),
    ));
    const second = await orderErstellenIdempotent(orderInput(
      secondProduktId,
      crypto.randomUUID(),
      "b".repeat(64),
    ));
    for (const id of [first.order.id, second.order.id]) {
      expect(await orderPaymentMethodClaimen(id, "kaspi")).toBe(true);
      expect(await orderKaspiCreateReservieren(id)).toEqual({ state: "started" });
    }

    const claims = await Promise.all([
      orderKaspiProviderReferenzBindenWennRecoverbar(first.order.id, "kaspi-shared"),
      orderKaspiProviderReferenzBindenWennRecoverbar(second.order.id, "kaspi-shared"),
    ]);
    expect(claims.filter(Boolean)).toHaveLength(1);

    const bound = await pool.query<{ id: string }>(
      `SELECT id FROM sebo.orders WHERE payment_meta->>'kaspi_payment_id' = 'kaspi-shared'`,
    );
    expect(bound.rows).toHaveLength(1);
  });

  it("persistiert Kaspi-Referenz und Redirect-URL im selben atomaren Claim", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(orderInput(
      produktId,
      crypto.randomUUID(),
      "8".repeat(64),
    ));
    expect(await orderPaymentMethodClaimen(created.order.id, "kaspi")).toBe(true);
    expect((await orderKaspiCreateReservieren(created.order.id)).state).toBe("started");

    expect(await orderKaspiProviderReferenzBindenWennRecoverbar(
      created.order.id,
      "kaspi-atomic-url",
      "https://kaspi.example/pay/atomic",
    )).toBe(true);

    const replay = await orderKaspiCreateReservieren(created.order.id);
    expect(replay).toMatchObject({
      state: "processing",
      paymentUrl: "https://kaspi.example/pay/atomic",
    });
    const persisted = await pool.query<{
      payment_id: string | null;
      payment_url: string | null;
    }>(
      `SELECT payment_meta->>'kaspi_payment_id' AS payment_id,
              payment_meta->>'kaspi_payment_url' AS payment_url
         FROM sebo.orders WHERE id = $1`,
      [created.order.id],
    );
    expect(persisted.rows[0]).toEqual({
      payment_id: "kaspi-atomic-url",
      payment_url: "https://kaspi.example/pay/atomic",
    });

    await pool.query(
      `UPDATE sebo.orders
          SET payment_meta = jsonb_set(payment_meta, '{kaspi_payment_url}', '"https://evil.example/pay"'::jsonb)
        WHERE id = $1`,
      [created.order.id],
    );
    await expect(orderKaspiCreateReservieren(created.order.id)).rejects.toThrow("inkonsistent");
    expect(await orderKaspiProviderReferenzBindenWennRecoverbar(
      created.order.id,
      "kaspi-atomic-url",
      "https://kaspi.example/pay/atomic",
    )).toBe(false);
  });

  it("reiht Paid-Effekte atomar und bei Replay ohne Duplikate ein", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(orderInput(
      produktId,
      crypto.randomUUID(),
      "9".repeat(64),
    ));

    await expect(
      orderAlsBezahltMarkierenWennPending(created.order.id, "provider-paid-effects"),
    ).resolves.toBe("transitioned");
    await expect(
      orderAlsBezahltMarkierenWennPending(created.order.id, "provider-paid-effects"),
    ).resolves.toBe("already-paid");

    const effects = await pool.query<{ effect_type: string }>(
      `SELECT effect_type FROM sebo.order_paid_effects WHERE order_id = $1 ORDER BY effect_type`,
      [created.order.id],
    );
    expect(effects.rows.map(row => row.effect_type)).toEqual([
      "coupon",
      "email",
      "loyalty_credit",
      "loyalty_redeem",
      "notification",
    ]);
  });

  it("fenced einen veralteten Paid-Effect-Worker nach Lease-Reclaim", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(orderInput(
      produktId,
      crypto.randomUUID(),
      "6".repeat(64),
    ));
    await orderAlsBezahltMarkierenWennPending(created.order.id, "provider-paid-fence");

    const firstLease = await paidEffectReserve(created.order.id, "email");
    expect(firstLease).toMatch(/^[0-9a-f-]{36}$/i);
    expect(await paidEffectReserve(created.order.id, "email")).toBeNull();
    await pool.query(
      `UPDATE sebo.order_paid_effects
          SET lease_expires_at = now() - interval '1 second'
        WHERE order_id = $1 AND effect_type = 'email'`,
      [created.order.id],
    );
    const secondLease = await paidEffectReserve(created.order.id, "email");
    expect(secondLease).toMatch(/^[0-9a-f-]{36}$/i);
    expect(secondLease).not.toBe(firstLease);
    await expect(
      paidEffectComplete(created.order.id, "email", firstLease!),
    ).rejects.toThrow(/verlor seinen Lease/);
    await expect(
      paidEffectComplete(created.order.id, "email", secondLease!),
    ).resolves.toBeUndefined();

    const status = await pool.query<{ status: string }>(
      `SELECT status FROM sebo.order_paid_effects
        WHERE order_id = $1 AND effect_type = 'email'`,
      [created.order.id],
    );
    expect(status.rows[0]?.status).toBe("completed");
  });

  it("verbucht Stripe-Mismatch nur als Reconciliation mit Provider-Istwerten", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(orderInput(
      produktId,
      crypto.randomUUID(),
      "9".repeat(64),
    ));
    expect(await orderPaymentMethodClaimen(created.order.id, "stripe_card")).toBe(true);
    expect(await orderSetPaymentMethod(created.order.id, {
      method: "stripe_card",
      status: "pending",
    })).toBe(true);

    await orderPaymentReconciliationRecorden(created.order.id, {
      provider: "stripe",
      paymentMethod: "stripe_card",
      providerReference: "pi_mismatch",
      eventId: "evt_mismatch",
      amountCents: created.order.total_cents - 1,
      currency: "EUR",
      meta: { amount_matches: false, currency_matches: false },
    });

    const row = await pool.query<{ payment_status: string }>(
      `SELECT payment_status FROM sebo.orders WHERE id = $1`,
      [created.order.id],
    );
    const summary = await paymentProviderSummary(created.order.id);
    expect(row.rows[0].payment_status).toBe("pending");
    expect(summary.charged_cents).toBe(0);
    expect(summary.records[0]).toMatchObject({
      status: "reconciliation",
      amount_cents: created.order.total_cents - 1,
      waehrung: "EUR",
      provider_reference: "pi_mismatch",
    });
  });

  it("hält Payment-Status und Methoden-Initiierung nach Paid monoton", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const input = orderInput(
      produktId,
      crypto.randomUUID(),
      "7".repeat(64),
    );
    const created = await orderErstellenIdempotent(input);

    expect(await orderPaymentMethodClaimen(created.order.id, "stripe_card")).toBe(true);
    expect(await orderSetPaymentMethod(created.order.id, {
      method: "stripe_card",
      status: "pending",
      meta: { stripe_session_id: "cs_monotonic" },
    })).toBe(true);
    expect(await orderSetPaymentStatus(created.order.id, "paid", { payment_intent_id: "pi_monotonic" })).toBe(true);

    const providerRecordsBefore = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM sebo.payment_provider_records WHERE order_id = $1`,
      [created.order.id],
    );
    expect(await orderSetPaymentStatus(created.order.id, "pending")).toBe(false);
    expect(await orderSetPaymentStatus(created.order.id, "failed")).toBe(false);
    expect(await orderSetPaymentMethod(created.order.id, {
      method: "stripe_card",
      status: "pending",
      meta: { late_route_write: true },
    })).toBe(false);

    const final = await pool.query<{ payment_status: string; payment_meta: Record<string, unknown> }>(
      `SELECT payment_status, payment_meta FROM sebo.orders WHERE id = $1`,
      [created.order.id],
    );
    const providerRecordsAfter = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM sebo.payment_provider_records WHERE order_id = $1`,
      [created.order.id],
    );
    expect(final.rows[0].payment_status).toBe("paid");
    expect(final.rows[0].payment_meta).not.toHaveProperty("late_route_write");
    expect(providerRecordsAfter.rows[0].count).toBe(providerRecordsBefore.rows[0].count);
  });

  it("verbucht kumulative Stripe-Teilrefunds nur als Delta und full terminal", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(
      orderInput(produktId, "550e8400-e29b-41d4-a716-446655440097", "7".repeat(64)),
    );
    expect(await orderPaymentMethodClaimen(created.order.id, "stripe_card")).toBe(true);
    expect(await orderAlsBezahltMarkierenWennPending(created.order.id, "pi_refund_delta")).toBe("transitioned");
    expect(await orderSetPaymentStatus(created.order.id, "paid", { stripe_payment_intent: "pi_refund_delta" })).toBe(true);

    await orderStripeRefundRecorden(created.order.id, {
      eventId: "evt_partial",
      paymentIntent: "pi_refund_delta",
      chargeId: "ch_refund_delta",
      cumulativeRefundCents: 25_000,
      currency: "KZT",
      full: false,
    });
    expect(await paymentProviderSummary(created.order.id)).toMatchObject({
      charged_cents: 100_000,
      refunded_cents: 25_000,
    });

    await orderStripeRefundRecorden(created.order.id, {
      eventId: "evt_full",
      paymentIntent: "pi_refund_delta",
      chargeId: "ch_refund_delta",
      cumulativeRefundCents: 100_000,
      currency: "KZT",
      full: true,
    });
    expect(await paymentProviderSummary(created.order.id)).toMatchObject({
      charged_cents: 100_000,
      refunded_cents: 100_000,
    });
    const state = await pool.query<{ status: string; payment_status: string }>(
      `SELECT status, payment_status FROM sebo.orders WHERE id = $1`,
      [created.order.id],
    );
    expect(state.rows[0]).toMatchObject({ status: "refunded", payment_status: "refunded" });
  });

  it("lässt parallele Payment-Updates einen terminalen Refund nicht regressieren", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const input = orderInput(
      produktId,
      crypto.randomUUID(),
      "a".repeat(64),
    );
    const { order } = await orderErstellenIdempotent(input);

    await Promise.all([
      pool.query(
        `UPDATE sebo.orders
         SET status = 'refunded', payment_status = 'refunded'
         WHERE id = $1`,
        [order.id],
      ),
      orderSetPaymentStatus(order.id, "pending", { race: "pending" }),
      orderSetPaymentStatus(order.id, "paid", { race: "paid" }),
    ]);

    const final = await pool.query<{ status: string; payment_status: string }>(
      `SELECT status, payment_status FROM sebo.orders WHERE id = $1`,
      [order.id],
    );
    expect(final.rows[0]).toMatchObject({ status: "refunded", payment_status: "refunded" });

    expect(await orderSetPaymentStatus(order.id, "paid", { race: "after_refund" })).toBe(false);
    const providerRegression = await pool.query<{ count: number }>(
      `SELECT count(*)::int AS count
       FROM sebo.payment_provider_records
       WHERE order_id = $1 AND status = 'paid' AND metadata->>'race' = 'after_refund'`,
      [order.id],
    );
    expect(providerRegression.rows[0].count).toBe(0);
  });

  it("serialisiert Paid und Cancel so, dass bezahlter Bestand nie freigegeben wird", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const input = orderInput(
      produktId,
      "550e8400-e29b-41d4-a716-446655440008",
      "8".repeat(64),
    );
    const created = await orderErstellenIdempotent(input);

    await Promise.all([
      orderAlsBezahltMarkierenWennPending(created.order.id, "pi_race"),
      orderCancelnWennPending(created.order.id, "provider race"),
    ]);

    const state = await pool.query<{
      status: string;
      lagerbestand: number;
      aktive_reservierungen: number;
    }>(
      `SELECT o.status, p.lagerbestand,
              count(r.id) FILTER (WHERE r.status = 'active')::int AS aktive_reservierungen
       FROM sebo.orders o
       JOIN sebo.produkte p ON p.id = $2
       LEFT JOIN sebo.inventory_reservations r ON r.order_id = o.id
       WHERE o.id = $1
       GROUP BY o.status, p.lagerbestand`,
      [created.order.id, produktId],
    );
    const row = state.rows[0];
    expect([
      ["paid", 0, 1],
      ["cancelled", 1, 0],
    ]).toContainEqual([row.status, row.lagerbestand, row.aktive_reservierungen]);
  });

  it("bindet einen frühen Stripe-PaymentIntent nur an den geclaimten Provider", async () => {
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(
      orderInput(produktId, "550e8400-e29b-41d4-a716-446655440098", "8".repeat(64)),
    );
    expect(await orderPaymentMethodClaimen(created.order.id, "stripe_card")).toBe(true);

    expect((await orderStripePaymentIntentVerknuepfenWennFrei(created.order.id, "pi_early"))?.stripe_payment_intent)
      .toBe("pi_early");
    expect((await orderStripePaymentIntentVerknuepfenWennFrei(created.order.id, "pi_early"))?.id)
      .toBe(created.order.id);
    expect(await orderStripePaymentIntentVerknuepfenWennFrei(created.order.id, "pi_other"))
      .toBeNull();
  });

  it("bindet einen frühen Stripe-Webhook nur an eine freie oder identische Session-ID", async () => {
    const produktId = await neuesProdukt();
    const input = orderInput(
      produktId,
      "550e8400-e29b-41d4-a716-446655440009",
      "9".repeat(64),
    );
    const created = await orderErstellenIdempotent(input);

    expect((await orderStripeSessionVerknuepfenWennFrei(created.order.id, "cs_early"))?.id)
      .toBe(created.order.id);
    expect((await orderStripeSessionVerknuepfenWennFrei(created.order.id, "cs_early"))?.id)
      .toBe(created.order.id);
    expect(await orderStripeSessionVerknuepfenWennFrei(created.order.id, "cs_foreign"))
      .toBeNull();
  });

  it("backfillt bestehende Kaspi-Referenzen und kann Migration 110 wiederholen", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(orderInput(
      produktId,
      crypto.randomUUID(),
      "7".repeat(64),
    ));
    expect(await orderPaymentMethodClaimen(created.order.id, "kaspi")).toBe(true);
    expect((await orderKaspiCreateReservieren(created.order.id)).state).toBe("started");
    await pool.query(
      `UPDATE sebo.orders
          SET payment_meta = payment_meta || '{"kaspi_payment_id":"kaspi-legacy-backfill","kaspi_payment_url":"https://kaspi.example/pay/legacy"}'::jsonb
        WHERE id = $1`,
      [created.order.id],
    );
    await pool.query(
      `DELETE FROM sebo.payment_provider_records
        WHERE order_id = $1 AND provider = 'kaspi' AND idempotency_key = 'kaspi:create'`,
      [created.order.id],
    );
    await pool.query(
      `DELETE FROM sebo.payment_provider_reference_claims
        WHERE provider = 'kaspi' AND provider_reference = 'kaspi-legacy-backfill'`,
    );

    const sql = readFileSync(
      new URL("../../../sql/110_checkout_order_idempotency.sql", import.meta.url),
      "utf8",
    );
    await pool.query(sql);
    const claim = await pool.query<{ order_id: string }>(
      `SELECT order_id FROM sebo.payment_provider_reference_claims
        WHERE provider = 'kaspi' AND provider_reference = 'kaspi-legacy-backfill'`,
    );
    expect(claim.rows).toEqual([{ order_id: created.order.id }]);
    const backfilledAttempt = await pool.query<{
      provider_reference: string;
      payment_url: string;
    }>(
      `SELECT provider_reference, metadata->>'payment_url' AS payment_url
         FROM sebo.payment_provider_records
        WHERE order_id = $1 AND idempotency_key = 'kaspi:create'`,
      [created.order.id],
    );
    expect(backfilledAttempt.rows).toEqual([{
      provider_reference: "kaspi-legacy-backfill",
      payment_url: "https://kaspi.example/pay/legacy",
    }]);
    expect(await orderKaspiCreateReservieren(created.order.id)).toEqual({
      state: "processing",
      paymentUrl: "https://kaspi.example/pay/legacy",
    });
    expect(await orderKaspiProviderReferenzBindenWennRecoverbar(
      created.order.id,
      "kaspi-legacy-backfill",
    )).toBe(true);
    await pool.query(sql);
  });

  it("installiert Currency-Constraints und lehnt ungültige Checkout-Währungen ab", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const input = orderInput(
      produktId,
      crypto.randomUUID(),
      "b".repeat(64),
    );
    const { order } = await orderErstellenIdempotent(input);

    const constraints = await pool.query<{ conname: string }>(
      `SELECT conname FROM pg_constraint
       WHERE conname = ANY($1::text[])
       ORDER BY conname`,
      [[
        "chk_orders_checkout_waehrung",
        "chk_product_variants_checkout_waehrung",
        "chk_produkte_checkout_waehrung",
      ]],
    );
    expect(constraints.rows.map(row => row.conname)).toEqual([
      "chk_orders_checkout_waehrung",
      "chk_product_variants_checkout_waehrung",
      "chk_produkte_checkout_waehrung",
    ]);

    await expect(pool.query(
      `UPDATE sebo.produkte SET waehrung = 'GBP' WHERE id = $1`,
      [produktId],
    )).rejects.toMatchObject({ code: "23514" });
    await expect(pool.query(
      `UPDATE sebo.orders SET waehrung = 'GBP' WHERE id = $1`,
      [order.id],
    )).rejects.toMatchObject({ code: "23514" });
  });

  it("erzwingt UUID-Key und Request-Hash als untrennbares DB-Paar", async () => {
    const pool = getTestPool()!;
    const produktId = await neuesProdukt();
    const created = await orderErstellenIdempotent(
      orderInput(produktId, "550e8400-e29b-41d4-a716-446655440007", "2".repeat(64)),
    );

    await expect(pool.query(
      `UPDATE sebo.orders SET checkout_request_hash = NULL WHERE id = $1`,
      [created.order.id],
    )).rejects.toMatchObject({ code: "23514" });

    await expect(pool.query(
      `UPDATE sebo.orders SET checkout_idempotency_key = 'frei-gewaehlt' WHERE id = $1`,
      [created.order.id],
    )).rejects.toMatchObject({ code: "23514" });
  });

  it("weist denselben Key mit verändertem Request-Hash geschlossen zurück", async () => {
    const produktId = await neuesProdukt();
    await orderErstellenIdempotent(
      orderInput(produktId, "550e8400-e29b-41d4-a716-446655440006", "c".repeat(64)),
    );

    await expect(
      orderErstellenIdempotent(
        orderInput(produktId, "550e8400-e29b-41d4-a716-446655440006", "d".repeat(64)),
      ),
    ).rejects.toBeInstanceOf(CheckoutIdempotencyConflictError);
  });
});
