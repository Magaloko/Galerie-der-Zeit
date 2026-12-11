import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import { __setPoolForTesting } from "../db";
import {
  webhookEventReserve, webhookEventMarkProcessed, webhookEventLinkOrder,
} from "../db/webhook-events";
import { orderErstellen } from "../db/orders";
import type { Address } from "@/types/commerce";

/**
 * Integrationstests für das Webhook-Idempotenz-Ledger — verhindert doppelte
 * Verarbeitung (doppelte Mails / Coupon-Verbuchung / Status-Updates) bei
 * Provider-Retries (Stripe/Kaspi/Telegram).
 */

const ADDR: Address = { strasse: "ул. Достык 1", plz: "050000", ort: "Алматы", land: "KZ" };

describe.skipIf(!testDbAvailable())("db/webhook-events Idempotenz (Integration)", () => {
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
      `TRUNCATE sebo.webhook_events, sebo.order_items, sebo.orders RESTART IDENTITY CASCADE`,
    );
  });

  it("frisches Event liefert einen Lease-Token", async () => {
    const lease = await webhookEventReserve("stripe", "evt_1", "checkout.session.completed", { a: 1 });
    expect(lease).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it("frisches processing-Event bleibt für parallelen Worker gesperrt", async () => {
    await webhookEventReserve("stripe", "evt_2", "type", {});
    const parallel = await webhookEventReserve("stripe", "evt_2", "type", {});
    expect(parallel).toBeNull();
  });

  it("fenced einen veralteten Worker nach Lease-Reclaim", async () => {
    const oldLease = await webhookEventReserve("stripe", "evt_stale", "type", {});
    expect(oldLease).not.toBeNull();
    await getTestPool()!.query(
      `UPDATE sebo.webhook_events
          SET lease_expires_at = now() - interval '1 minute'
        WHERE provider = 'stripe' AND event_id = 'evt_stale'`,
    );
    const newLease = await webhookEventReserve("stripe", "evt_stale", "type", {});
    expect(newLease).not.toBeNull();
    expect(newLease).not.toBe(oldLease);

    await expect(
      webhookEventMarkProcessed("stripe", "evt_stale", oldLease!),
    ).rejects.toThrow(/Lease/);
    await expect(
      webhookEventMarkProcessed("stripe", "evt_stale", newLease!),
    ).resolves.toBeUndefined();
  });

  it("nach markProcessed wird ein Duplikat übersprungen", async () => {
    const lease = await webhookEventReserve("kaspi", "evt_3", "payment.paid", {});
    await webhookEventMarkProcessed("kaspi", "evt_3", lease!);

    const duplicate = await webhookEventReserve("kaspi", "evt_3", "payment.paid", {});
    expect(duplicate).toBeNull();
  });

  it("gleiche event_id bei verschiedenen Providern kollidiert NICHT", async () => {
    const stripeLease = await webhookEventReserve("stripe", "shared_id", "t", {});
    await webhookEventMarkProcessed("stripe", "shared_id", stripeLease!);

    // Anderer Provider, gleiche ID → eigener Slot → frisch
    const kaspi = await webhookEventReserve("kaspi", "shared_id", "t", {});
    expect(kaspi).not.toBeNull();
  });

  it("linkOrder backfillt order_id", async () => {
    const order = await orderErstellen({
      customer_email: "kunde@test.kz", items: [],
      subtotal_cents: 0, tax_total_cents: 0, total_cents: 0,
      billing_address: ADDR, shipping_address: ADDR, customer_type: "b2c",
    });
    const lease = await webhookEventReserve("stripe", "evt_link", "t", {});
    await webhookEventLinkOrder("stripe", "evt_link", order.id, lease!);

    const r = await getTestPool()!.query<{ order_id: string | null }>(
      `SELECT order_id FROM sebo.webhook_events WHERE provider = 'stripe' AND event_id = 'evt_link'`);
    expect(r.rows[0].order_id).toBe(order.id);
  });
});
