import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import { __setPoolForTesting } from "../db";
import {
  InventoryUnavailableError,
  inventoryReservationsAblaufen,
  orderCanceln,
  orderErstellen,
  orderErstellenIdempotent,
} from "../db/orders";
import type { Address } from "@/types/commerce";
import { orderPaymentMethodClaimen } from "../db/order-payment";

/**
 * Integrationstests für die ECHTE orderErstellen()-Funktion (nicht nachgebautes
 * SQL). Deckt den geschäftskritischsten Geldpfad ab: atomare Lager-Reservierung,
 * Oversell-Race bei Unikaten, und Transaktions-Rollback bei Teil-Ausverkauf.
 */

const ADDR: Address = { strasse: "ул. Достык 1", plz: "050000", ort: "Алматы", land: "KZ" };
let seq = 0;

function item(produktId: string | null, name = "Unikat", menge = 1, cents = 100000) {
  return {
    produkt_id: produktId, produkt_name: name, menge,
    einzelpreis_cents: cents, tax_rate: 12, tax_amount_cents: 0, tax_exempt: false,
  };
}

async function neuesProdukt(lager: number, name = "Unikat"): Promise<string> {
  const p = getTestPool()!;
  const r = await p.query<{ id: string }>(
    `INSERT INTO sebo.produkte (name, slug, preis, lagerbestand, aktiv, veroeffentlicht_am)
     VALUES ($1, $2, 100000, $3, true, now()) RETURNING id`,
    [name, `unikat-${++seq}`, lager],
  );
  return r.rows[0].id;
}

const baseOrder = {
  customer_email: "kunde@test.kz",
  subtotal_cents: 100000, tax_total_cents: 0, total_cents: 100000,
  billing_address: ADDR, shipping_address: ADDR, customer_type: "b2c",
};

describe.skipIf(!testDbAvailable())("db/orderErstellen (Integration)", () => {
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
      `TRUNCATE sebo.stock_movements, sebo.order_items, sebo.orders, sebo.produkte RESTART IDENTITY CASCADE`,
    );
  });

  it("reserviert Lagerbestand atomar + legt stock_movement an", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1);

    const order = await orderErstellen({ ...baseOrder, items: [item(pid)] });
    expect(order.id).toBeTruthy();
    expect(order.status).toBe("pending");

    const lager = await p.query<{ lagerbestand: number }>(
      `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`, [pid]);
    expect(lager.rows[0].lagerbestand).toBe(0);

    const mv = await p.query<{ typ: string; menge_delta: number }>(
      `SELECT typ, menge_delta FROM sebo.stock_movements WHERE produkt_id = $1`, [pid]);
    expect(mv.rows).toHaveLength(1);
    expect(mv.rows[0].typ).toBe("order_reserve");
    expect(mv.rows[0].menge_delta).toBe(-1);
  });

  it("gibt jeder neuen Inventory-Reservation einen expliziten Ablaufzeitpunkt", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1, "Reservation mit TTL");
    const before = Date.now();

    const order = await orderErstellen({ ...baseOrder, items: [item(pid, "Reservation mit TTL")] });
    const reservation = await p.query<{ expires_at: Date }>(
      `SELECT expires_at FROM sebo.inventory_reservations WHERE order_id = $1`,
      [order.id],
    );

    expect(reservation.rows).toHaveLength(1);
    const ttlMinutes = (reservation.rows[0].expires_at.getTime() - before) / 60_000;
    expect(ttlMinutes).toBeGreaterThanOrEqual(29);
    expect(ttlMinutes).toBeLessThanOrEqual(31);
  });

  it("kann Migration 111 wiederholen und installiert Default, NOT NULL sowie partiellen Index", async () => {
    const p = getTestPool()!;
    const sql = readFileSync(
      new URL("../../../sql/111_inventory_reservation_expiry.sql", import.meta.url),
      "utf8",
    );
    await p.query(sql);
    await p.query(sql);

    const column = await p.query<{ is_nullable: string; column_default: string | null }>(
      `SELECT is_nullable, column_default
         FROM information_schema.columns
        WHERE table_schema = 'sebo'
          AND table_name = 'inventory_reservations'
          AND column_name = 'expires_at'`,
    );
    expect(column.rows[0]?.is_nullable).toBe("NO");
    expect(column.rows[0]?.column_default).toMatch(/00:30:00|30 mins/);

    const index = await p.query<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes
        WHERE schemaname = 'sebo'
          AND indexname = 'idx_inventory_reservations_active_expiry'`,
    );
    expect(index.rows[0]?.indexdef).toMatch(/WHERE[\s\S]*status[\s\S]*active/);
  });

  it("kann Migration 112 wiederholen und claimt Providerreferenzen global über Spalten und Provider", async () => {
    const p = getTestPool()!;
    const sql = readFileSync(
      new URL("../../../sql/112_global_payment_reference_claims.sql", import.meta.url),
      "utf8",
    );
    await p.query(sql);
    await p.query(sql);

    const pid = await neuesProdukt(2, "Globaler Payment Claim");
    const first = await orderErstellen({ ...baseOrder, items: [item(pid, "Globaler Payment Claim")] });
    const second = await orderErstellen({ ...baseOrder, items: [item(pid, "Globaler Payment Claim")] });
    await p.query(
      `UPDATE sebo.orders SET stripe_payment_intent = $1 WHERE id = $2`,
      ["shared-cross-provider-reference", first.id],
    );

    await expect(
      p.query(
        `UPDATE sebo.orders SET payment_reference = $1 WHERE id = $2`,
        ["shared-cross-provider-reference", second.id],
      ),
    ).rejects.toMatchObject({ code: "23505" });

    const claims = await p.query<{ order_id: string }>(
      `SELECT order_id FROM sebo.global_payment_provider_reference_claims
        WHERE provider_reference = $1`,
      ["shared-cross-provider-reference"],
    );
    expect(claims.rows).toEqual([{ order_id: first.id }]);
  });

  it("migriert einen befüllten Reconciliation-Zwischenstand konfliktbewusst und wiederholbar", async () => {
    const p = getTestPool()!;
    const sql = readFileSync(new URL("../../../sql/112_global_payment_reference_claims.sql", import.meta.url), "utf8");
    const pid = await neuesProdukt(1, "Intermediate Reconciliation");
    const order = await orderErstellen({ ...baseOrder, items: [item(pid, "Intermediate Reconciliation")] });
    const claimedId = crypto.randomUUID();
    const conflictId = crypto.randomUUID();

    await p.query(`DROP TABLE sebo.payment_manual_reconciliations CASCADE`);
    await p.query(`DROP TABLE sebo.global_payment_provider_reference_claims CASCADE`);
    await p.query(`
      CREATE TABLE sebo.global_payment_provider_reference_claims (
        provider_reference text PRIMARY KEY,
        order_id uuid NOT NULL,
        source text NOT NULL,
        erstellt_am timestamptz NOT NULL DEFAULT now(),
        aktualisiert_am timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE sebo.payment_manual_reconciliations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        source text NOT NULL,
        customer_id uuid,
        telegram_chat_id bigint,
        telegram_payment_charge_id text NOT NULL UNIQUE,
        provider_payment_charge_id text NOT NULL UNIQUE,
        amount_minor integer NOT NULL,
        currency text NOT NULL,
        payload jsonb NOT NULL DEFAULT '{}'::jsonb,
        status text NOT NULL DEFAULT 'open',
        erstellt_am timestamptz NOT NULL DEFAULT now(),
        aktualisiert_am timestamptz NOT NULL DEFAULT now()
      )
    `);
    await p.query(
      `INSERT INTO sebo.global_payment_provider_reference_claims
         (provider_reference, order_id, source)
       VALUES ('intermediate-conflict-provider', $1, 'legacy-order-claim')`,
      [order.id],
    );
    await p.query(
      `INSERT INTO sebo.payment_manual_reconciliations
         (id, source, telegram_payment_charge_id, provider_payment_charge_id,
          amount_minor, currency, payload)
       VALUES
         ($1, 'legacy', 'intermediate-tg-claimed', 'intermediate-free-provider', 100, 'EUR', '{}'),
         ($2, 'legacy', 'intermediate-tg-conflict', 'intermediate-conflict-provider', 200, 'EUR', '{}')`,
      [claimedId, conflictId],
    );

    await p.query(sql);
    await p.query(sql);

    const records = await p.query<{
      id: string;
      claim_status: string;
      claim_owner_key: string;
      conflicting_owner_key: string | null;
      conflicting_order_id: string | null;
    }>(
      `SELECT id, claim_status, claim_owner_key, conflicting_owner_key, conflicting_order_id
         FROM sebo.payment_manual_reconciliations
        ORDER BY telegram_payment_charge_id`,
    );
    expect(records.rows).toEqual([
      {
        id: claimedId,
        claim_status: "claimed",
        claim_owner_key: `manual:${claimedId}`,
        conflicting_owner_key: null,
        conflicting_order_id: null,
      },
      {
        id: conflictId,
        claim_status: "conflict",
        claim_owner_key: `manual:${conflictId}`,
        conflicting_owner_key: `order:${order.id}`,
        conflicting_order_id: order.id,
      },
    ]);
    const claims = await p.query<{ provider_reference: string; order_id: string | null; owner_key: string }>(
      `SELECT provider_reference, order_id, owner_key
         FROM sebo.global_payment_provider_reference_claims
        WHERE provider_reference LIKE 'intermediate-%'
        ORDER BY provider_reference`,
    );
    expect(claims.rows).toEqual([
      {
        provider_reference: "intermediate-conflict-provider",
        order_id: order.id,
        owner_key: `order:${order.id}`,
      },
      {
        provider_reference: "intermediate-free-provider",
        order_id: null,
        owner_key: `manual:${claimedId}`,
      },
    ]);
  });

  it("bricht Migration-112-Backfill bei vorbestehendem Manual-Claim mit 23505 ab und bewahrt den Owner", async () => {
    const p = getTestPool()!;
    const sql = readFileSync(new URL("../../../sql/112_global_payment_reference_claims.sql", import.meta.url), "utf8");
    const pid = await neuesProdukt(1, "Manual Backfill Conflict");
    const order = await orderErstellen({ ...baseOrder, items: [item(pid, "Manual Backfill Conflict")] });
    const manualId = crypto.randomUUID();
    const ownerKey = `manual:${manualId}`;

    await p.query(`ALTER TABLE sebo.orders DISABLE TRIGGER USER`);
    try {
      await p.query(`UPDATE sebo.orders SET payment_reference = 'manual-before-backfill' WHERE id = $1`, [order.id]);
    } finally {
      await p.query(`ALTER TABLE sebo.orders ENABLE TRIGGER USER`);
    }
    await p.query(
      `INSERT INTO sebo.global_payment_provider_reference_claims
         (provider_reference, order_id, owner_key, source)
       VALUES ('manual-before-backfill', NULL, $1, 'test')`,
      [ownerKey],
    );

    await expect(p.query(sql)).rejects.toMatchObject({ code: "23505" });
    const claim = await p.query<{ order_id: string | null; owner_key: string }>(
      `SELECT order_id, owner_key FROM sebo.global_payment_provider_reference_claims
        WHERE provider_reference = 'manual-before-backfill'`,
    );
    expect(claim.rows).toEqual([{ order_id: null, owner_key: ownerKey }]);
  });

  it("erzwingt owner_key/order_id-Konsistenz in Constraint und Claim-Funktion", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1, "Owner Consistency");
    const order = await orderErstellen({ ...baseOrder, items: [item(pid, "Owner Consistency")] });
    await expect(p.query(
      `INSERT INTO sebo.global_payment_provider_reference_claims
         (provider_reference, order_id, owner_key, source)
       VALUES ('bad-owner-direct', $1, $2, 'test')`,
      [order.id, `order:${crypto.randomUUID()}`],
    )).rejects.toMatchObject({ code: "23514" });
    await expect(p.query(
      `SELECT sebo.claim_payment_provider_reference('bad-owner-function', $1, $2, 'test')`,
      [order.id, `manual:${crypto.randomUUID()}`],
    )).rejects.toMatchObject({ code: "23514" });
  });

  it("blockiert die transaktionale Order-Reservierung bei aktivem Kurator-Hold", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1, "Reserviertes Unikat");
    await p.query(
      `UPDATE sebo.produkte
       SET reserviert_bis = now() + interval '2 hours', reserviert_von = 'VIP Lead'
       WHERE id = $1`,
      [pid],
    );

    await expect(
      orderErstellen({ ...baseOrder, items: [item(pid, "Reserviertes Unikat")] }),
    ).rejects.toBeInstanceOf(InventoryUnavailableError);

    const lager = await p.query<{ lagerbestand: number }>(
      `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`, [pid]);
    expect(lager.rows[0].lagerbestand).toBe(1);
    const orders = await p.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM sebo.orders`);
    expect(orders.rows[0].n).toBe(0);
  });

  it("typisiert auch einen Inventory-Level-Race als nicht verfügbar", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1, "Inventory-Race");
    const location = await p.query<{ id: string }>(
      `SELECT id FROM sebo.stock_locations WHERE aktiv = true ORDER BY is_default DESC LIMIT 1`,
    );
    await p.query(
      `INSERT INTO sebo.inventory_levels
         (produkt_id, location_id, stocked_quantity, reserved_quantity)
       VALUES ($1, $2, 0, 0)`,
      [pid, location.rows[0].id],
    );

    await expect(
      orderErstellen({ ...baseOrder, items: [item(pid, "Inventory-Race")] }),
    ).rejects.toBeInstanceOf(InventoryUnavailableError);
  });

  it("lässt eine abgelaufene providerfreie Reservation genau einmal auslaufen", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1, "Ablaufendes Unikat");
    const { order } = await orderErstellenIdempotent({
      ...baseOrder,
      items: [item(pid, "Ablaufendes Unikat")],
      checkout_idempotency_key: crypto.randomUUID(),
      checkout_request_hash: "a".repeat(64),
    });
    await p.query(
      `UPDATE sebo.inventory_reservations
       SET expires_at = now() - interval '1 minute'
       WHERE order_id = $1`,
      [order.id],
    );

    const first = await inventoryReservationsAblaufen(10);
    const retry = await inventoryReservationsAblaufen(10);

    expect(first).toMatchObject({ candidates: 1, expired: 1, skipped: 0, failed: [] });
    expect(retry).toMatchObject({ candidates: 0, expired: 0, skipped: 0, failed: [] });

    const state = await p.query<{
      order_status: string;
      reservation_status: string;
      lagerbestand: number;
      reserved_quantity: number;
    }>(
      `SELECT o.status AS order_status,
              ir.status AS reservation_status,
              p.lagerbestand,
              il.reserved_quantity
       FROM sebo.orders o
       JOIN sebo.inventory_reservations ir ON ir.order_id = o.id
       JOIN sebo.produkte p ON p.id = ir.produkt_id
       JOIN sebo.inventory_levels il
         ON il.produkt_id = ir.produkt_id AND il.location_id = ir.location_id
       WHERE o.id = $1`,
      [order.id],
    );
    expect(state.rows[0]).toMatchObject({
      order_status: "cancelled",
      reservation_status: "expired",
      lagerbestand: 1,
      reserved_quantity: 0,
    });
  });

  it("lässt bei zwei parallelen Expiry-Workern genau einmal Bestand frei", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1, "Parallel ablaufendes Unikat");
    const { order } = await orderErstellenIdempotent({
      ...baseOrder,
      items: [item(pid, "Parallel ablaufendes Unikat")],
      checkout_idempotency_key: crypto.randomUUID(),
      checkout_request_hash: "c".repeat(64),
    });
    await p.query(
      `UPDATE sebo.inventory_reservations
       SET expires_at = now() - interval '1 minute'
       WHERE order_id = $1`,
      [order.id],
    );

    const results = await Promise.all([
      inventoryReservationsAblaufen(10),
      inventoryReservationsAblaufen(10),
    ]);

    expect(results.reduce((sum, result) => sum + result.expired, 0)).toBe(1);
    expect(results.flatMap(result => result.failed)).toEqual([]);
    const state = await p.query<{
      order_status: string;
      reservation_status: string;
      lagerbestand: number;
      release_movements: number;
    }>(
      `SELECT o.status AS order_status,
              ir.status AS reservation_status,
              p.lagerbestand,
              (SELECT COUNT(*)::int
                 FROM sebo.stock_movements sm
                WHERE sm.order_id = o.id AND sm.typ = 'order_release') AS release_movements
       FROM sebo.orders o
       JOIN sebo.inventory_reservations ir ON ir.order_id = o.id
       JOIN sebo.produkte p ON p.id = ir.produkt_id
       WHERE o.id = $1`,
      [order.id],
    );
    expect(state.rows[0]).toMatchObject({
      order_status: "cancelled",
      reservation_status: "expired",
      lagerbestand: 1,
      release_movements: 1,
    });
  });

  it("serialisiert Expiry gegen Payment-Method-Claim ohne bezahlbare stornierte Order", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1, "Payment-Race Unikat");
    const { order } = await orderErstellenIdempotent({
      ...baseOrder,
      items: [item(pid, "Payment-Race Unikat")],
      checkout_idempotency_key: crypto.randomUUID(),
      checkout_request_hash: "d".repeat(64),
    });
    await p.query(
      `UPDATE sebo.inventory_reservations
       SET expires_at = now() - interval '1 minute'
       WHERE order_id = $1`,
      [order.id],
    );

    const [expiry, claimed] = await Promise.all([
      inventoryReservationsAblaufen(10),
      orderPaymentMethodClaimen(order.id, "stripe_card"),
    ]);

    expect(expiry.failed).toEqual([]);
    const state = await p.query<{
      order_status: string;
      payment_method: string | null;
      reservation_status: string;
      lagerbestand: number;
    }>(
      `SELECT o.status AS order_status,
              o.payment_method,
              ir.status AS reservation_status,
              p.lagerbestand
       FROM sebo.orders o
       JOIN sebo.inventory_reservations ir ON ir.order_id = o.id
       JOIN sebo.produkte p ON p.id = ir.produkt_id
       WHERE o.id = $1`,
      [order.id],
    );

    if (state.rows[0].order_status === "cancelled") {
      expect(claimed).toBe(false);
      expect(state.rows[0]).toMatchObject({
        payment_method: null,
        reservation_status: "expired",
        lagerbestand: 1,
      });
    } else {
      expect(claimed).toBe(true);
      expect(state.rows[0]).toMatchObject({
        order_status: "pending",
        payment_method: "stripe_card",
        reservation_status: "active",
        lagerbestand: 0,
      });
    }
  });

  it("überspringt abgelaufene Reservations mit gebundenem Zahlungsprovider", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1, "Provider-geschütztes Unikat");
    const { order } = await orderErstellenIdempotent({
      ...baseOrder,
      items: [item(pid, "Provider-geschütztes Unikat")],
      checkout_idempotency_key: crypto.randomUUID(),
      checkout_request_hash: "b".repeat(64),
    });
    await p.query(
      `UPDATE sebo.orders
       SET payment_method = 'stripe_card',
           payment_status = 'pending',
           stripe_session_id = 'cs_expiry_protected'
       WHERE id = $1`,
      [order.id],
    );
    await p.query(
      `UPDATE sebo.inventory_reservations
       SET expires_at = now() - interval '1 minute'
       WHERE order_id = $1`,
      [order.id],
    );

    const result = await inventoryReservationsAblaufen(10);

    expect(result).toMatchObject({ candidates: 1, expired: 0, skipped: 1, failed: [] });
    const state = await p.query<{
      order_status: string;
      reservation_status: string;
      lagerbestand: number;
    }>(
      `SELECT o.status AS order_status, ir.status AS reservation_status, p.lagerbestand
       FROM sebo.orders o
       JOIN sebo.inventory_reservations ir ON ir.order_id = o.id
       JOIN sebo.produkte p ON p.id = ir.produkt_id
       WHERE o.id = $1`,
      [order.id],
    );
    expect(state.rows[0]).toMatchObject({
      order_status: "pending",
      reservation_status: "active",
      lagerbestand: 0,
    });
  });

  it("lässt manuell erzeugte providerfreie Orders nicht automatisch auslaufen", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1, "Manuelle Order");
    const order = await orderErstellen({
      ...baseOrder,
      items: [item(pid, "Manuelle Order")],
      kunden_notiz: "Создано вручную",
    });
    await p.query(
      `UPDATE sebo.inventory_reservations
       SET expires_at = now() - interval '1 minute'
       WHERE order_id = $1`,
      [order.id],
    );

    const result = await inventoryReservationsAblaufen(10);

    expect(result).toMatchObject({ candidates: 0, expired: 0, skipped: 0, failed: [] });
    const state = await p.query<{ order_status: string; reservation_status: string }>(
      `SELECT o.status AS order_status, ir.status AS reservation_status
       FROM sebo.orders o
       JOIN sebo.inventory_reservations ir ON ir.order_id = o.id
       WHERE o.id = $1`,
      [order.id],
    );
    expect(state.rows[0]).toMatchObject({
      order_status: "pending",
      reservation_status: "active",
    });
  });

  it("gibt Bestand bei wiederholter Stornierung genau einmal frei", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1);
    const order = await orderErstellen({ ...baseOrder, items: [item(pid)] });

    await orderCanceln(order.id, "Kundentest");
    await orderCanceln(order.id, "Retry desselben Requests");

    const lager = await p.query<{ lagerbestand: number }>(
      `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`, [pid]);
    expect(lager.rows[0].lagerbestand).toBe(1);

    const releases = await p.query<{ n: number }>(
      `SELECT COUNT(*)::int AS n
       FROM sebo.stock_movements
       WHERE order_id = $1 AND typ = 'order_release'`,
      [order.id],
    );
    expect(releases.rows[0].n).toBe(1);
  });

  it("gibt Bestand bei zwei parallelen Stornierungen genau einmal frei", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1);
    const order = await orderErstellen({ ...baseOrder, items: [item(pid)] });

    await Promise.all([
      orderCanceln(order.id, "Parallel A"),
      orderCanceln(order.id, "Parallel B"),
    ]);

    const lager = await p.query<{ lagerbestand: number }>(
      `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`, [pid]);
    expect(lager.rows[0].lagerbestand).toBe(1);

    const releases = await p.query<{ n: number }>(
      `SELECT COUNT(*)::int AS n
       FROM sebo.stock_movements
       WHERE order_id = $1 AND typ = 'order_release'`,
      [order.id],
    );
    expect(releases.rows[0].n).toBe(1);
  });

  it("Oversell-Race: 2 parallele Orders auf lagerbestand=1 → genau EINE gewinnt", async () => {
    const p = getTestPool()!;
    const pid = await neuesProdukt(1);

    const ergebnisse = await Promise.allSettled([
      orderErstellen({ ...baseOrder, items: [item(pid)] }),
      orderErstellen({ ...baseOrder, items: [item(pid)] }),
    ]);

    const erfolg = ergebnisse.filter(r => r.status === "fulfilled").length;
    const fehler = ergebnisse.filter(r => r.status === "rejected").length;
    expect(erfolg).toBe(1);
    expect(fehler).toBe(1);

    const lager = await p.query<{ lagerbestand: number }>(
      `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`, [pid]);
    expect(lager.rows[0].lagerbestand).toBe(0);

    const cnt = await p.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM sebo.orders`);
    expect(cnt.rows[0].n).toBe(1);
  });

  it("Multi-Item, ein Item ausverkauft → komplette Order rollt zurück", async () => {
    const p = getTestPool()!;
    const a = await neuesProdukt(1, "Item A");
    const b = await neuesProdukt(0, "Item B");   // out of stock

    await expect(
      orderErstellen({ ...baseOrder, items: [item(a, "Item A"), item(b, "Item B")] }),
    ).rejects.toThrow();

    // Rollback: A's Bestand wieder 1, keine Order, keine Movements
    const lagerA = await p.query<{ lagerbestand: number }>(
      `SELECT lagerbestand FROM sebo.produkte WHERE id = $1`, [a]);
    expect(lagerA.rows[0].lagerbestand).toBe(1);

    const cnt = await p.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM sebo.orders`);
    expect(cnt.rows[0].n).toBe(0);

    const mv = await p.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM sebo.stock_movements`);
    expect(mv.rows[0].n).toBe(0);
  });
});
