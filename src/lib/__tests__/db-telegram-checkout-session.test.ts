import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { sendMessageMock, notifyOrderPaidMock } = vi.hoisted(() => ({
  sendMessageMock: vi.fn().mockResolvedValue({ ok: true }),
  notifyOrderPaidMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../telegram/client", async () => {
  const actual = await vi.importActual<typeof import("../telegram/client")>("../telegram/client");
  return { ...actual, sendMessage: sendMessageMock };
});
vi.mock("../cache/public-catalog", () => ({ revalidatePublicCatalogCache: vi.fn() }));
vi.mock("../notifications/customer-telegram", () => ({
  notifyOrderPlaced: vi.fn().mockResolvedValue(undefined),
  notifyOrderPaid: notifyOrderPaidMock,
  notifyOrderPaidStrict: notifyOrderPaidMock,
  notifyOrderShipped: vi.fn().mockResolvedValue(undefined),
  notifyOrderCancelled: vi.fn().mockResolvedValue(undefined),
}));

import { __setPoolForTesting } from "../db";
import {
  inventoryReservationsAblaufen,
  orderErstellen,
  orderStatusUpdate,
} from "../db/orders";
import { orderPaymentMethodClaimen } from "../db/order-payment";
import {
  TelegramCheckoutPreparationError,
  telegramCheckoutOrderVorbereiten,
  telegramCheckoutZahlungFinalisieren,
} from "../db/telegram-checkout";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import { handleSuccessfulPayment } from "../telegram/payment-handler";
import { orderPaidFinalisierungAnstossen } from "../payment/paid-effects";
import type { TelegramSuccessfulPayment } from "../telegram/client";

const CHAT_ID = 777;
const ADDRESS = { strasse: "Test 1", plz: "050000", ort: "Almaty", land: "KZ" };

async function checkoutFixture() {
  const pool = getTestPool()!;
  const customer = await pool.query<{ id: string }>(
    `INSERT INTO sebo.customers (email, vorname, customer_type, telegram_chat_id)
     VALUES ('telegram-race@test.kz', 'Race', 'b2c', $1) RETURNING id`,
    [CHAT_ID],
  );
  const product = await pool.query<{ id: string }>(
    `INSERT INTO sebo.produkte
       (name, slug, beschreibung, preis, waehrung, lagerbestand, verkauft, aktiv, veroeffentlicht_am, artikel_code)
     VALUES ('Telegram Race', 'telegram-race', 'Test', 100, 'KZT', 2, false, true, now(), 'TG-RACE')
     RETURNING id`,
  );
  const orderInput = {
    customer_id: customer.rows[0].id,
    customer_email: "telegram-race@test.kz",
    customer_name: "Race",
    items: [{
      produkt_id: product.rows[0].id,
      produkt_name: "Telegram Race",
      produkt_slug: "telegram-race",
      menge: 1,
      einzelpreis_cents: 10_000,
      tax_rate: 12,
      tax_amount_cents: 1_071,
      tax_exempt: false,
    }],
    subtotal_cents: 10_000,
    rabatt_cents: 0,
    versand_cents: 0,
    tax_total_cents: 1_071,
    total_cents: 10_000,
    waehrung: "KZT",
    billing_address: ADDRESS,
    shipping_address: ADDRESS,
    customer_type: "b2c",
  };
  const session = await pool.query<{ id: string }>(
    `INSERT INTO sebo.telegram_checkout_sessions
       (customer_id, telegram_chat_id, currency, subtotal_cents, tax_total_cents,
        total_cents, items, order_input, expires_at)
     VALUES ($1,$2,'KZT',10000,1071,10000,$3::jsonb,$4::jsonb,now() + interval '30 minutes')
     RETURNING id`,
    [customer.rows[0].id, CHAT_ID, JSON.stringify(orderInput.items), JSON.stringify(orderInput)],
  );
  const payment: TelegramSuccessfulPayment = {
    currency: "KZT",
    total_amount: 10_000,
    invoice_payload: JSON.stringify({ sid: session.rows[0].id }),
    telegram_payment_charge_id: "tg-charge-race",
    provider_payment_charge_id: "provider-charge-race",
  };
  return {
    customerId: customer.rows[0].id,
    productId: product.rows[0].id,
    sessionId: session.rows[0].id,
    orderInput,
    payment,
  };
}

async function checkoutVorbereiten(fixture: Awaited<ReturnType<typeof checkoutFixture>>) {
  return telegramCheckoutOrderVorbereiten({
    sessionId: fixture.sessionId,
    telegramUserId: CHAT_ID,
    currency: fixture.payment.currency,
    totalAmount: fixture.payment.total_amount,
  });
}

async function persistedState(fixture: Awaited<ReturnType<typeof checkoutFixture>>) {
  const pool = getTestPool()!;
  const orders = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM sebo.orders WHERE customer_id = $1`,
    [fixture.customerId],
  );
  const session = await pool.query<{ status: string; order_id: string | null }>(
    `SELECT status, order_id FROM sebo.telegram_checkout_sessions WHERE id = $1`,
    [fixture.sessionId],
  );
  const stock = await pool.query<{ lagerbestand: number }>(
    `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`,
    [fixture.productId],
  );
  return { orderCount: orders.rows[0].count, session: session.rows[0], stock: stock.rows[0].lagerbestand };
}

describe.skipIf(!testDbAvailable())("Telegram Checkout Session (Integration)", () => {
  beforeAll(async () => {
    await setupTestSchema();
    __setPoolForTesting(getTestPool());
  });
  afterAll(async () => {
    __setPoolForTesting(null);
    await teardownTestDb();
  });
  beforeEach(async () => {
    sendMessageMock.mockClear();
    notifyOrderPaidMock.mockClear();
    await getTestPool()!.query(
      "TRUNCATE sebo.payment_manual_reconciliations, sebo.global_payment_provider_reference_claims, sebo.customers, sebo.produkte RESTART IDENTITY CASCADE",
    );
  });

  it("verarbeitet zwei parallele successful_payment-Events genau einmal", async () => {
    const fixture = await checkoutFixture();
    await checkoutVorbereiten(fixture);

    await Promise.all([
      handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token"),
      handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token"),
    ]);

    const state = await persistedState(fixture);
    expect(state.orderCount).toBe(1);
    expect(state.session).toMatchObject({ status: "paid" });
    expect(state.session.order_id).toBeTruthy();
    expect(state.stock).toBe(1);
  });

  it("reserviert vor pre_checkout atomar und wiederverwendet dieselbe Order", async () => {
    const fixture = await checkoutFixture();

    const first = await telegramCheckoutOrderVorbereiten({
      sessionId: fixture.sessionId,
      telegramUserId: CHAT_ID,
      currency: "KZT",
      totalAmount: 10_000,
      shippingAddress: ADDRESS,
    });
    const retry = await telegramCheckoutOrderVorbereiten({
      sessionId: fixture.sessionId,
      telegramUserId: CHAT_ID,
      currency: "KZT",
      totalAmount: 10_000,
      shippingAddress: ADDRESS,
    });

    expect(retry.id).toBe(first.id);
    const state = await getTestPool()!.query<{
      order_id: string; session_status: string; order_status: string;
      reservation_status: string; lagerbestand: number; payment_method: string;
    }>(
      `SELECT t.order_id, t.status AS session_status, o.status AS order_status,
              o.payment_method, ir.status AS reservation_status, p.lagerbestand
         FROM sebo.telegram_checkout_sessions t
         JOIN sebo.orders o ON o.id = t.order_id
         JOIN sebo.inventory_reservations ir ON ir.order_id = o.id
         JOIN sebo.produkte p ON p.id = ir.produkt_id
        WHERE t.id = $1`,
      [fixture.sessionId],
    );
    expect(state.rows).toHaveLength(1);
    expect(state.rows[0]).toMatchObject({
      order_id: first.id,
      session_status: "pending",
      order_status: "pending",
      payment_method: "telegram_payments",
      reservation_status: "active",
      lagerbestand: 1,
    });
    expect(await orderPaymentMethodClaimen(first.id, "stripe_card")).toBe(false);
  });

  it("weist einen nach Invoice-Erzeugung gesetzten Hold vor pre_checkout ohne Order ab", async () => {
    const fixture = await checkoutFixture();
    await getTestPool()!.query(
      `UPDATE sebo.produkte
          SET reserviert_bis = now() + interval '1 hour', reserviert_von = 'Kurator'
        WHERE id = $1`,
      [fixture.productId],
    );

    await expect(telegramCheckoutOrderVorbereiten({
      sessionId: fixture.sessionId,
      telegramUserId: CHAT_ID,
      currency: "KZT",
      totalAmount: 10_000,
      shippingAddress: ADDRESS,
    })).rejects.toBeInstanceOf(TelegramCheckoutPreparationError);

    const state = await getTestPool()!.query<{ orders: number; order_id: string | null; lagerbestand: number }>(
      `SELECT (SELECT count(*)::int FROM sebo.orders) AS orders,
              t.order_id, p.lagerbestand
         FROM sebo.telegram_checkout_sessions t
         JOIN sebo.produkte p ON p.id = $2
        WHERE t.id = $1`,
      [fixture.sessionId, fixture.productId],
    );
    expect(state.rows[0]).toEqual({ orders: 0, order_id: null, lagerbestand: 2 });
  });

  it("gibt eine unbezahlte vorab verknüpfte Telegram-Order per TTL wieder frei", async () => {
    const fixture = await checkoutFixture();
    const order = await telegramCheckoutOrderVorbereiten({
      sessionId: fixture.sessionId,
      telegramUserId: CHAT_ID,
      currency: "KZT",
      totalAmount: 10_000,
      shippingAddress: ADDRESS,
    });
    await getTestPool()!.query(
      `UPDATE sebo.inventory_reservations SET expires_at = now() - interval '1 minute' WHERE order_id = $1`,
      [order.id],
    );

    await expect(inventoryReservationsAblaufen(10)).resolves.toMatchObject({ expired: 1, failed: [] });
    const state = await getTestPool()!.query<{
      order_status: string; session_status: string; reservation_status: string; lagerbestand: number;
    }>(
      `SELECT o.status AS order_status, t.status AS session_status,
              ir.status AS reservation_status, p.lagerbestand
         FROM sebo.orders o
         JOIN sebo.telegram_checkout_sessions t ON t.order_id = o.id
         JOIN sebo.inventory_reservations ir ON ir.order_id = o.id
         JOIN sebo.produkte p ON p.id = ir.produkt_id
        WHERE o.id = $1`,
      [order.id],
    );
    expect(state.rows[0]).toMatchObject({
      order_status: "cancelled",
      session_status: "expired",
      reservation_status: "expired",
      lagerbestand: 2,
    });
  });

  it("belebt nach gewonnener Expiry ein spätes successful_payment nicht wieder", async () => {
    const fixture = await checkoutFixture();
    const order = await telegramCheckoutOrderVorbereiten({
      sessionId: fixture.sessionId,
      telegramUserId: CHAT_ID,
      currency: "KZT",
      totalAmount: 10_000,
      shippingAddress: ADDRESS,
    });
    await getTestPool()!.query(
      `UPDATE sebo.inventory_reservations SET expires_at = now() - interval '1 minute' WHERE order_id = $1`,
      [order.id],
    );
    await inventoryReservationsAblaufen(10);

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);

    const state = await getTestPool()!.query<{
      order_status: string; session_status: string; reservation_status: string; lagerbestand: number;
    }>(
      `SELECT o.status AS order_status, t.status AS session_status,
              ir.status AS reservation_status, p.lagerbestand
         FROM sebo.orders o
         JOIN sebo.telegram_checkout_sessions t ON t.order_id = o.id
         JOIN sebo.inventory_reservations ir ON ir.order_id = o.id
         JOIN sebo.produkte p ON p.id = ir.produkt_id
        WHERE o.id = $1`,
      [order.id],
    );
    expect(state.rows[0]).toEqual({
      order_status: "cancelled",
      session_status: "expired",
      reservation_status: "expired",
      lagerbestand: 2,
    });
    expect(sendMessageMock).toHaveBeenCalledWith(
      "test-token",
      CHAT_ID,
      expect.stringContaining("проверим платёж вручную"),
    );
  });

  it("finalisiert eine vor pre_checkout verknüpfte Order ohne zweite Reservierung", async () => {
    const fixture = await checkoutFixture();
    const prepared = await telegramCheckoutOrderVorbereiten({
      sessionId: fixture.sessionId,
      telegramUserId: CHAT_ID,
      currency: "KZT",
      totalAmount: 10_000,
      shippingAddress: ADDRESS,
    });

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);
    const state = await persistedState(fixture);
    const orders = await getTestPool()!.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM sebo.orders WHERE id = $1`,
      [prepared.id],
    );
    expect(orders.rows[0].count).toBe(1);
    expect(state.session).toEqual({ status: "paid", order_id: prepared.id });
    expect(state.stock).toBe(1);
  });

  it("bezahlt eine vorbereitete Telegram-Order nicht mit einer bereits gebundenen Stripe-Charge", async () => {
    const fixture = await checkoutFixture();
    const prepared = await telegramCheckoutOrderVorbereiten({
      sessionId: fixture.sessionId,
      telegramUserId: CHAT_ID,
      currency: "KZT",
      totalAmount: 10_000,
      shippingAddress: ADDRESS,
    });
    const stripeOrder = await orderErstellen({
      ...fixture.orderInput,
      stripe_payment_intent: fixture.payment.provider_payment_charge_id,
    });

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);

    const state = await getTestPool()!.query<{
      prepared_status: string; prepared_payment_status: string;
      stripe_status: string; session_status: string;
    }>(
      `SELECT prepared.status AS prepared_status,
              prepared.payment_status AS prepared_payment_status,
              stripe_order.status AS stripe_status,
              session.status AS session_status
         FROM sebo.orders prepared
         JOIN sebo.telegram_checkout_sessions session ON session.order_id = prepared.id
         JOIN sebo.orders stripe_order ON stripe_order.id = $2
        WHERE prepared.id = $1`,
      [prepared.id, stripeOrder.id],
    );
    expect(state.rows[0]).toEqual({
      prepared_status: "pending",
      prepared_payment_status: "unpaid",
      stripe_status: "pending",
      session_status: "pending",
    });
    expect(sendMessageMock).toHaveBeenCalledWith(
      "test-token",
      CHAT_ID,
      expect.stringContaining("проверим"),
    );
  });

  it("lässt bei parallelem Telegram-/Stripe-Claim derselben Providerreferenz exakt eine Order gewinnen", async () => {
    const fixture = await checkoutFixture();
    const prepared = await checkoutVorbereiten(fixture);
    const stripeOrder = await orderErstellen(fixture.orderInput);

    const [telegramResult, stripeResult] = await Promise.allSettled([
      handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token"),
      orderStatusUpdate(stripeOrder.id, "paid", {
        bezahlt: true,
        stripe_payment_intent: fixture.payment.provider_payment_charge_id,
      }),
    ]);

    expect(telegramResult.status).toBe("fulfilled");
    const orders = await getTestPool()!.query<{
      id: string; status: string; stripe_payment_intent: string | null; payment_reference: string | null;
    }>(
      `SELECT id, status, stripe_payment_intent, payment_reference
         FROM sebo.orders WHERE id = ANY($1::uuid[]) ORDER BY id`,
      [[prepared.id, stripeOrder.id]],
    );
    const paid = orders.rows.filter((row) => row.status === "paid");
    expect(paid).toHaveLength(1);
    if (stripeResult.status === "rejected") {
      expect(stripeResult.reason).toMatchObject({ code: "23505" });
    }

    const claims = await getTestPool()!.query<{ order_id: string }>(
      `SELECT order_id FROM sebo.global_payment_provider_reference_claims
        WHERE provider_reference = $1`,
      [fixture.payment.provider_payment_charge_id],
    );
    expect(claims.rows).toHaveLength(1);
    expect(claims.rows[0].order_id).toBe(paid[0].id);
  });

  it("lässt nur den aktuellen Claim-Token-Inhaber eine vorbereitete Order finalisieren", async () => {
    const fixture = await checkoutFixture();
    const prepared = await telegramCheckoutOrderVorbereiten({
      sessionId: fixture.sessionId,
      telegramUserId: CHAT_ID,
      currency: "KZT",
      totalAmount: 10_000,
      shippingAddress: ADDRESS,
    });
    await getTestPool()!.query(
      `UPDATE sebo.telegram_checkout_sessions
          SET status = 'processing',
              telegram_payment_charge_id = $2,
              provider_payment_charge_id = $3,
              claim_token = gen_random_uuid(),
              aktualisiert_am = now()
        WHERE id = $1`,
      [
        fixture.sessionId,
        fixture.payment.telegram_payment_charge_id,
        fixture.payment.provider_payment_charge_id,
      ],
    );

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(false);

    const state = await getTestPool()!.query<{
      order_status: string; payment_status: string; session_status: string;
    }>(
      `SELECT o.status AS order_status, o.payment_status, t.status AS session_status
         FROM sebo.telegram_checkout_sessions t
         JOIN sebo.orders o ON o.id = t.order_id
        WHERE t.id = $1 AND o.id = $2`,
      [fixture.sessionId, prepared.id],
    );
    expect(state.rows[0]).toEqual({
      order_status: "pending",
      payment_status: "unpaid",
      session_status: "processing",
    });
  });

  it("führt eine gültige Legacy-Payload ausschließlich in manuelle Reconciliation", async () => {
    const fixture = await checkoutFixture();
    const foreignOrder = await orderErstellen({
      ...fixture.orderInput,
      stripe_payment_intent: fixture.payment.provider_payment_charge_id,
    });
    const legacyPayment = {
      ...fixture.payment,
      invoice_payload: JSON.stringify({
        cid: fixture.customerId,
        items: [[fixture.productId, 1]],
        ts: Date.now(),
      }),
    };

    await expect(handleSuccessfulPayment(legacyPayment, CHAT_ID, "test-token")).resolves.toBe(true);

    const order = await getTestPool()!.query<{ status: string }>(
      `SELECT status FROM sebo.orders WHERE id = $1`,
      [foreignOrder.id],
    );
    expect(order.rows[0].status).toBe("pending");
    expect((await persistedState(fixture)).orderCount).toBe(1);
    const reconciliation = await getTestPool()!.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM sebo.payment_manual_reconciliations
        WHERE provider_payment_charge_id = $1 AND status = 'open'`,
      [fixture.payment.provider_payment_charge_id],
    );
    expect(reconciliation.rows[0].count).toBe(1);
    const audit = await getTestPool()!.query<{
      claim_status: string; claim_owner_key: string; conflicting_owner_key: string;
      conflicting_order_id: string;
    }>(
      `SELECT claim_status, claim_owner_key, conflicting_owner_key, conflicting_order_id
         FROM sebo.payment_manual_reconciliations
        WHERE provider_payment_charge_id = $1`,
      [fixture.payment.provider_payment_charge_id],
    );
    expect(audit.rows[0]).toMatchObject({
      claim_status: "conflict",
      conflicting_owner_key: `order:${foreignOrder.id}`,
      conflicting_order_id: foreignOrder.id,
    });
    expect(audit.rows[0].claim_owner_key).toMatch(/^manual:/);
    expect(sendMessageMock.mock.calls.map((call: unknown[]) => String(call[2] ?? "")).join("\n"))
      .toContain("устаревший счёт");
  });

  it("führt eine belastete Session ohne vorbereitete Order ausschließlich in manuelle Reconciliation", async () => {
    const fixture = await checkoutFixture();

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);

    const state = await persistedState(fixture);
    expect(state.orderCount).toBe(0);
    expect(state.session).toEqual({ status: "failed", order_id: null });
    expect(state.stock).toBe(2);
    const claim = await getTestPool()!.query<{ order_id: string | null; owner_key: string }>(
      `SELECT order_id, owner_key FROM sebo.global_payment_provider_reference_claims
        WHERE provider_reference = $1`,
      [fixture.payment.provider_payment_charge_id],
    );
    expect(claim.rows).toHaveLength(1);
    expect(claim.rows[0].order_id).toBeNull();
    expect(claim.rows[0].owner_key).toMatch(/^manual:/);
    const reconciliation = await getTestPool()!.query<{ claim_status: string; claim_owner_key: string }>(
      `SELECT claim_status, claim_owner_key FROM sebo.payment_manual_reconciliations
        WHERE provider_payment_charge_id = $1`,
      [fixture.payment.provider_payment_charge_id],
    );
    expect(reconciliation.rows).toEqual([{
      claim_status: "claimed",
      claim_owner_key: claim.rows[0].owner_key,
    }]);
    expect(sendMessageMock.mock.calls.map((call: unknown[]) => String(call[2] ?? "")).join("\n"))
      .toContain("проверим платёж вручную");
  });

  it("überschreibt bei manueller Session-Reconciliation keine bereits gebundenen Charge-IDs", async () => {
    const fixture = await checkoutFixture();
    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);

    const secondCharge = {
      ...fixture.payment,
      telegram_payment_charge_id: "tg-charge-second",
      provider_payment_charge_id: "provider-charge-second",
    };
    await expect(handleSuccessfulPayment(secondCharge, CHAT_ID, "test-token")).resolves.toBe(true);

    const session = await getTestPool()!.query<{
      status: string; telegram_payment_charge_id: string; provider_payment_charge_id: string;
    }>(
      `SELECT status, telegram_payment_charge_id, provider_payment_charge_id
       FROM sebo.telegram_checkout_sessions WHERE id = $1`,
      [fixture.sessionId],
    );
    expect(session.rows[0]).toEqual({
      status: "failed",
      telegram_payment_charge_id: fixture.payment.telegram_payment_charge_id,
      provider_payment_charge_id: fixture.payment.provider_payment_charge_id,
    });
    expect((await persistedState(fixture)).orderCount).toBe(0);
  });

  it("persistiert auch fehlgeschlagene Successful-Payment-Validierung samt globalem Claim", async () => {
    const fixture = await checkoutFixture();
    const invalid = { ...fixture.payment, invoice_payload: "{kaputt" };

    await expect(handleSuccessfulPayment(invalid, CHAT_ID, "test-token")).resolves.toBe(true);

    const row = await getTestPool()!.query<{ claim_status: string; owner_key: string }>(
      `SELECT pmr.claim_status, claim.owner_key
         FROM sebo.payment_manual_reconciliations pmr
         JOIN sebo.global_payment_provider_reference_claims claim
           ON claim.provider_reference = pmr.provider_payment_charge_id
        WHERE pmr.telegram_payment_charge_id = $1`,
      [invalid.telegram_payment_charge_id],
    );
    expect(row.rows).toHaveLength(1);
    expect(row.rows[0].claim_status).toBe("claimed");
    expect(row.rows[0].owner_key).toMatch(/^manual:/);
  });

  it("auditiert dieselbe Telegram-Charge mit abweichender Providercharge als eigenes belastetes Ereignis", async () => {
    const fixture = await checkoutFixture();
    const first = { ...fixture.payment, invoice_payload: "{kaputt" };
    const second = {
      ...first,
      provider_payment_charge_id: "provider-charge-anomalous-replay",
    };

    await expect(handleSuccessfulPayment(first, CHAT_ID, "test-token")).resolves.toBe(true);
    await expect(handleSuccessfulPayment(second, CHAT_ID, "test-token")).resolves.toBe(true);

    const records = await getTestPool()!.query<{ provider_payment_charge_id: string; claim_status: string }>(
      `SELECT provider_payment_charge_id, claim_status
         FROM sebo.payment_manual_reconciliations
        WHERE telegram_payment_charge_id = $1
        ORDER BY provider_payment_charge_id`,
      [first.telegram_payment_charge_id],
    );
    expect(records.rows).toEqual([
      { provider_payment_charge_id: first.provider_payment_charge_id, claim_status: "claimed" },
      { provider_payment_charge_id: second.provider_payment_charge_id, claim_status: "claimed" },
    ].sort((a, b) => a.provider_payment_charge_id.localeCompare(b.provider_payment_charge_id)));
    const claims = await getTestPool()!.query<{ count: number }>(
      `SELECT count(*)::int AS count
         FROM sebo.global_payment_provider_reference_claims
        WHERE provider_reference = ANY($1::text[])`,
      [[first.provider_payment_charge_id, second.provider_payment_charge_id]],
    );
    expect(claims.rows[0]?.count).toBe(2);
  });

  it("hält identische Reconciliation-Replays idempotent und auditiert Betrag/Währung separat", async () => {
    const fixture = await checkoutFixture();
    const first = { ...fixture.payment, invoice_payload: "{kaputt" };
    const amountReplay = { ...first, total_amount: first.total_amount + 1 };
    const currencyReplay = { ...first, currency: "USD" };

    await handleSuccessfulPayment(first, CHAT_ID, "test-token");
    await handleSuccessfulPayment(first, CHAT_ID, "test-token");
    await handleSuccessfulPayment(amountReplay, CHAT_ID, "test-token");
    await handleSuccessfulPayment(currencyReplay, CHAT_ID, "test-token");

    const records = await getTestPool()!.query<{ amount_minor: number; currency: string; claim_status: string }>(
      `SELECT amount_minor, currency, claim_status
         FROM sebo.payment_manual_reconciliations
        WHERE telegram_payment_charge_id = $1
        ORDER BY amount_minor, currency`,
      [first.telegram_payment_charge_id],
    );
    expect(records.rows).toEqual([
      { amount_minor: first.total_amount, currency: first.currency, claim_status: "claimed" },
      { amount_minor: first.total_amount, currency: "USD", claim_status: "conflict" },
      { amount_minor: first.total_amount + 1, currency: first.currency, claim_status: "conflict" },
    ]);
    const claim = await getTestPool()!.query<{ count: number }>(
      `SELECT count(*)::int AS count
         FROM sebo.global_payment_provider_reference_claims
        WHERE provider_reference = $1`,
      [first.provider_payment_charge_id],
    );
    expect(claim.rows[0].count).toBe(1);
  });

  it("finalisiert weder bei NULL noch bei abweichender session.order_id eine Input-Order", async () => {
    const fixture = await checkoutFixture();
    const prepared = await checkoutVorbereiten(fixture);
    const foreign = await orderErstellen(fixture.orderInput);
    const claimed = await getTestPool()!.query<{ claim_token: string }>(
      `UPDATE sebo.telegram_checkout_sessions
          SET status = 'processing', telegram_payment_charge_id = $2,
              provider_payment_charge_id = $3, claim_token = gen_random_uuid()
        WHERE id = $1 RETURNING claim_token`,
      [fixture.sessionId, fixture.payment.telegram_payment_charge_id, fixture.payment.provider_payment_charge_id],
    );
    const base = {
      sessionId: fixture.sessionId,
      claimToken: claimed.rows[0].claim_token,
      telegramPaymentChargeId: fixture.payment.telegram_payment_charge_id,
      providerPaymentChargeId: fixture.payment.provider_payment_charge_id,
      currency: fixture.payment.currency,
      totalAmount: fixture.payment.total_amount,
    };
    await expect(telegramCheckoutZahlungFinalisieren({ ...base, orderId: foreign.id }))
      .resolves.toBe("invalid-order");
    await getTestPool()!.query(`UPDATE sebo.telegram_checkout_sessions SET order_id = NULL WHERE id = $1`, [fixture.sessionId]);
    await expect(telegramCheckoutZahlungFinalisieren({ ...base, orderId: prepared.id }))
      .resolves.toBe("invalid-order");
    const states = await getTestPool()!.query<{ id: string; status: string }>(
      `SELECT id, status FROM sebo.orders WHERE id = ANY($1::uuid[])`, [[prepared.id, foreign.id]],
    );
    expect(states.rows.every((row) => row.status === "pending")).toBe(true);
  });

  it("sperrt Prepared-Finalisierung bei Stripe-Fence und schreibt Reconciliation", async () => {
    const fixture = await checkoutFixture();
    const prepared = await checkoutVorbereiten(fixture);
    await getTestPool()!.query(`UPDATE sebo.orders SET stripe_session_id = 'foreign-session' WHERE id = $1`, [prepared.id]);

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);

    const state = await getTestPool()!.query<{ order_status: string; session_status: string; reconciliations: number }>(
      `SELECT o.status AS order_status, t.status AS session_status,
              (SELECT count(*)::int FROM sebo.payment_manual_reconciliations
                WHERE provider_payment_charge_id = $2) AS reconciliations
         FROM sebo.orders o JOIN sebo.telegram_checkout_sessions t ON t.order_id = o.id
        WHERE o.id = $1`,
      [prepared.id, fixture.payment.provider_payment_charge_id],
    );
    expect(state.rows[0]).toEqual({ order_status: "pending", session_status: "failed", reconciliations: 1 });
  });

  it("prüft beim Paid-Replay den gelockten Providerrecord statt vorzeitig zurückzukehren", async () => {
    const fixture = await checkoutFixture();
    await checkoutVorbereiten(fixture);
    await handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token");
    await getTestPool()!.query(
      `UPDATE sebo.payment_provider_records SET provider = 'stripe' WHERE provider_reference = $1`,
      [fixture.payment.provider_payment_charge_id],
    );

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);

    const reconciliation = await getTestPool()!.query<{ claim_status: string; conflicting_owner_key: string }>(
      `SELECT claim_status, conflicting_owner_key FROM sebo.payment_manual_reconciliations
        WHERE provider_payment_charge_id = $1`,
      [fixture.payment.provider_payment_charge_id],
    );
    expect(reconciliation.rows).toHaveLength(1);
    expect(reconciliation.rows[0].claim_status).toBe("conflict");
    expect(reconciliation.rows[0].conflicting_owner_key).toMatch(/^order:/);
  });

  it("übernimmt keine frische processing-Session eines parallelen Handlers", async () => {
    const fixture = await checkoutFixture();
    const existingOrder = await orderErstellen({
      ...fixture.orderInput,
      stripe_payment_intent: fixture.payment.provider_payment_charge_id,
    });
    await getTestPool()!.query(
      `UPDATE sebo.telegram_checkout_sessions
       SET status = 'processing', telegram_payment_charge_id = $1,
           provider_payment_charge_id = $2, aktualisiert_am = now()
       WHERE id = $3`,
      [
        fixture.payment.telegram_payment_charge_id,
        fixture.payment.provider_payment_charge_id,
        fixture.sessionId,
      ],
    );

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(false);

    const order = await getTestPool()!.query<{ status: string }>(
      `SELECT status FROM sebo.orders WHERE id = $1`,
      [existingOrder.id],
    );
    const state = await persistedState(fixture);
    expect(order.rows[0].status).toBe("pending");
    expect(state.session).toEqual({ status: "processing", order_id: null });
  });

  it("beansprucht einen verwaisten processing-Claim nur für manuelle Reconciliation erneut", async () => {
    const fixture = await checkoutFixture();
    await getTestPool()!.query(
      `UPDATE sebo.telegram_checkout_sessions
       SET status = 'processing', telegram_payment_charge_id = $1,
           provider_payment_charge_id = $2, aktualisiert_am = now() - interval '10 minutes'
       WHERE id = $3`,
      [
        fixture.payment.telegram_payment_charge_id,
        fixture.payment.provider_payment_charge_id,
        fixture.sessionId,
      ],
    );

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);

    const state = await persistedState(fixture);
    expect(state.orderCount).toBe(0);
    expect(state.session).toEqual({ status: "failed", order_id: null });
    expect(state.stock).toBe(2);
  });

  it("weist denselben Provider-Charge bei einer zweiten Session fail-closed ab", async () => {
    const fixture = await checkoutFixture();
    await checkoutVorbereiten(fixture);
    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);

    const second = await getTestPool()!.query<{ id: string }>(
      `INSERT INTO sebo.telegram_checkout_sessions
         (customer_id, telegram_chat_id, currency, subtotal_cents, rabatt_cents,
          versand_cents, tax_total_cents, total_cents, items, order_input,
          commerce_context, expires_at)
       SELECT customer_id, telegram_chat_id, currency, subtotal_cents, rabatt_cents,
              versand_cents, tax_total_cents, total_cents, items, order_input,
              commerce_context, now() + interval '30 minutes'
       FROM sebo.telegram_checkout_sessions WHERE id = $1
       RETURNING id`,
      [fixture.sessionId],
    );
    const replay = {
      ...fixture.payment,
      invoice_payload: JSON.stringify({ sid: second.rows[0].id }),
    };

    await expect(handleSuccessfulPayment(replay, CHAT_ID, "test-token")).resolves.toBe(true);

    const orders = await getTestPool()!.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM sebo.orders WHERE customer_id = $1`,
      [fixture.customerId],
    );
    const secondState = await getTestPool()!.query<{ status: string; order_id: string | null }>(
      `SELECT status, order_id FROM sebo.telegram_checkout_sessions WHERE id = $1`,
      [second.rows[0].id],
    );
    expect(orders.rows[0].count).toBe(1);
    expect(secondState.rows[0].order_id).toBeNull();
    expect(secondState.rows[0].status).not.toBe("paid");
  });

  it("behandelt paid-Replay mit passenden Charges idempotent statt als manuellen Fehler", async () => {
    const fixture = await checkoutFixture();
    await checkoutVorbereiten(fixture);
    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);
    sendMessageMock.mockClear();

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);

    const messages = sendMessageMock.mock.calls.map((call: unknown[]) => String(call[2] ?? "")).join("\n");
    expect(messages).toContain("Платёж уже обработан");
    expect(messages).not.toContain("данные заказа изменились");
    expect((await persistedState(fixture)).orderCount).toBe(1);
  });

  it("übernimmt auch nach Sicherheitsfrist keine unverlinkte Order mit passender Referenz", async () => {
    const fixture = await checkoutFixture();
    const existingOrder = await orderErstellen({
      ...fixture.orderInput,
      stripe_payment_intent: fixture.payment.provider_payment_charge_id,
    });
    await getTestPool()!.query(
      `UPDATE sebo.telegram_checkout_sessions
       SET status = 'processing', telegram_payment_charge_id = $1,
           provider_payment_charge_id = $2, aktualisiert_am = now() - interval '10 minutes',
           expires_at = now() - interval '1 minute'
       WHERE id = $3`,
      [fixture.payment.telegram_payment_charge_id, fixture.payment.provider_payment_charge_id, fixture.sessionId],
    );

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(false);

    const state = await persistedState(fixture);
    expect(state.session).toEqual({ status: "processing", order_id: null });
    const order = await getTestPool()!.query<{ status: string }>(
      `SELECT status FROM sebo.orders WHERE id = $1`,
      [existingOrder.id],
    );
    expect(order.rows[0].status).toBe("pending");
  });

  it("regrediert bei paid-Replay keinen fortgeschrittenen Orderstatus", async () => {
    const fixture = await checkoutFixture();
    await checkoutVorbereiten(fixture);
    await handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token");
    const paid = await persistedState(fixture);
    await orderStatusUpdate(paid.session.order_id!, "fulfilled");
    notifyOrderPaidMock.mockClear();

    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);

    const order = await getTestPool()!.query<{ status: string }>(
      `SELECT status FROM sebo.orders WHERE id = $1`,
      [paid.session.order_id],
    );
    expect(order.rows[0].status).toBe("fulfilled");
    expect(notifyOrderPaidMock).not.toHaveBeenCalled();
  });

  it("führt Paid-Side-Effects bei parallelen verlinkten Replays nicht erneut aus", async () => {
    const fixture = await checkoutFixture();
    await checkoutVorbereiten(fixture);
    await expect(handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token")).resolves.toBe(true);
    await vi.waitFor(() => expect(notifyOrderPaidMock).toHaveBeenCalledTimes(1));
    const paid = await persistedState(fixture);
    notifyOrderPaidMock.mockClear();

    await Promise.all([
      handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token"),
      handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token"),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(notifyOrderPaidMock).not.toHaveBeenCalled();

    const order = await getTestPool()!.query<{ status: string }>(
      `SELECT status FROM sebo.orders WHERE id = $1`,
      [paid.session.order_id],
    );
    expect(order.rows[0].status).toBe("paid");
  });

  it("verhindert Claim-Takeover während die atomare Finalisierung auf den Order-Lock wartet", async () => {
    const fixture = await checkoutFixture();
    const prepared = await checkoutVorbereiten(fixture);
    const pool = getTestPool()!;
    const locker = await pool.connect();
    await locker.query("BEGIN");
    await locker.query(`SELECT id FROM sebo.orders WHERE id = $1 FOR UPDATE`, [prepared.id]);

    try {
      const workerA = handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token");
      let tokenA: string | null = null;
      await vi.waitFor(async () => {
        const state = await pool.query<{ status: string; claim_token: string | null }>(
          `SELECT status, claim_token FROM sebo.telegram_checkout_sessions WHERE id = $1`,
          [fixture.sessionId],
        );
        expect(state.rows[0].status).toBe("processing");
        expect(state.rows[0].claim_token).toBeTruthy();
        tokenA = state.rows[0].claim_token;
      });

      const workerB = handleSuccessfulPayment(fixture.payment, CHAT_ID, "test-token");
      await new Promise((resolve) => setTimeout(resolve, 100));
      const whileBlocked = await pool.query<{ claim_token: string | null }>(
        `SELECT claim_token FROM sebo.telegram_checkout_sessions WHERE id = $1`,
        [fixture.sessionId],
      );
      expect(whileBlocked.rows[0].claim_token).toBe(tokenA);

      await locker.query("COMMIT");
      await Promise.allSettled([workerA, workerB]);
    } finally {
      await locker.query("ROLLBACK").catch(() => {});
      locker.release();
    }

    const state = await persistedState(fixture);
    expect(state.orderCount).toBe(1);
    expect(state.session).toEqual({ status: "paid", order_id: prepared.id });
    expect(state.stock).toBe(1);
  }, 15_000);
});
