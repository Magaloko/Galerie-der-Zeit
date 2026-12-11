import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  orderById: vi.fn(),
  markOrderPaid: vi.fn(),
  orderSetPaymentStatus: vi.fn(),
  bindKaspiReference: vi.fn(),
  verifySignature: vi.fn(),
  reserve: vi.fn(),
  istVerarbeitet: vi.fn(),
  link: vi.fn(),
  markProcessed: vi.fn(),
  paidFinalisieren: vi.fn(),
}));

vi.mock("../db/orders", () => ({
  orderById: mocks.orderById,
  orderAlsBezahltMarkierenWennPending: mocks.markOrderPaid,
}));
vi.mock("../db/order-payment", () => ({
  orderSetPaymentStatus: mocks.orderSetPaymentStatus,
  orderKaspiProviderReferenzBindenWennRecoverbar: mocks.bindKaspiReference,
}));
vi.mock("../payment/kaspi", () => ({ verifyKaspiWebhookSignature: mocks.verifySignature }));
vi.mock("../db/webhook-events", () => ({
  WebhookLedgerError: class WebhookLedgerError extends Error {},
  webhookEventReserve: mocks.reserve,
  webhookEventIstVerarbeitet: mocks.istVerarbeitet,
  webhookEventAntwortStatus: (processed: boolean) => processed ? 200 : 503,
  webhookEventLinkOrder: mocks.link,
  webhookEventMarkProcessed: mocks.markProcessed,
}));

vi.mock("../payment/paid-effects", () => ({
  orderPaidFinalisierungAnstossen: mocks.paidFinalisieren,
}));

import { POST } from "@/app/api/payment/kaspi/webhook/route";

const LEASE = "22222222-2222-4222-8222-222222222222";

const ORDER = {
  id: "11111111-1111-4111-8111-111111111111",
  total_cents: 125000,
  payment_method: "kaspi",
  payment_status: "pending",
  payment_meta: { kaspi_payment_id: "kaspi-42" },
};

function request(payload: Record<string, unknown>, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/payment/kaspi/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(payload),
  });
}

const VALID_PAYLOAD = {
  eventId: "evt-kaspi-1",
  merchantOrderId: ORDER.id,
  orderId: "kaspi-42",
  status: "SUCCESS",
  amount: 1250,
  currency: "KZT",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.verifySignature.mockResolvedValue(true);
  mocks.orderById.mockResolvedValue(ORDER);
  mocks.reserve.mockResolvedValue(LEASE);
  mocks.markOrderPaid.mockResolvedValue("transitioned");
  mocks.orderSetPaymentStatus.mockResolvedValue(true);
  mocks.bindKaspiReference.mockResolvedValue(true);
});

describe("Kaspi webhook fail-closed", () => {
  it("lehnt fehlende Signatur ab", async () => {
    const response = await POST(request(VALID_PAYLOAD));
    expect(response.status).toBe(401);
    expect(mocks.verifySignature).not.toHaveBeenCalled();
  });

  it("lehnt falschen Betrag vor Ledger und Payment-Mutation ab", async () => {
    const response = await POST(request(
      { ...VALID_PAYLOAD, amount: 1249 },
      { "x-kaspi-signature": "a".repeat(64) },
    ));
    expect(response.status).toBe(422);
    expect(mocks.reserve).not.toHaveBeenCalled();
    expect(mocks.orderSetPaymentStatus).not.toHaveBeenCalled();
  });

  it.each([1249.999, 1250.001, 1250.004])(
    "lehnt gebrochene Tenge %s ohne Rundung ab",
    async amount => {
      const response = await POST(request(
        { ...VALID_PAYLOAD, amount },
        { "x-kaspi-signature": "a".repeat(64) },
      ));
      expect(response.status).toBe(422);
      expect(mocks.reserve).not.toHaveBeenCalled();
      expect(mocks.orderSetPaymentStatus).not.toHaveBeenCalled();
    },
  );

  it("bindet eine nach erfolgreichem Create noch fehlende Providerreferenz recoverbar", async () => {
    mocks.orderById.mockResolvedValue({ ...ORDER, payment_meta: {} });
    const response = await POST(request(
      VALID_PAYLOAD,
      { "x-kaspi-signature": "a".repeat(64) },
    ));
    expect(response.status).toBe(200);
    expect(mocks.bindKaspiReference).toHaveBeenCalledWith(ORDER.id, "kaspi-42");
    expect(mocks.markOrderPaid).toHaveBeenCalledWith(ORDER.id, "kaspi-42");
  });

  it("lehnt eine abweichende Providerreferenz ab", async () => {
    const response = await POST(request(
      { ...VALID_PAYLOAD, orderId: "kaspi-other" },
      { "x-kaspi-signature": "a".repeat(64) },
    ));
    expect(response.status).toBe(409);
    expect(mocks.reserve).not.toHaveBeenCalled();
  });

  it("verarbeitet ein signiertes, passendes Success-Event idempotent", async () => {
    const response = await POST(request(
      VALID_PAYLOAD,
      { "x-kaspi-signature": "a".repeat(64), "x-kaspi-event-id": "evt-kaspi-1" },
    ));
    expect(response.status).toBe(200);
    expect(mocks.reserve).toHaveBeenCalledWith("kaspi", "evt-kaspi-1", "SUCCESS", VALID_PAYLOAD);
    expect(mocks.link).toHaveBeenCalledWith("kaspi", "evt-kaspi-1", ORDER.id, LEASE);
    expect(mocks.markOrderPaid).toHaveBeenCalledWith(ORDER.id, "kaspi-42");
    expect(mocks.orderSetPaymentStatus).toHaveBeenCalledWith(
      ORDER.id,
      "paid",
      expect.objectContaining({ kaspi_payment_id: "kaspi-42", kaspi_amount: 1250 }),
    );
    expect(mocks.markProcessed).toHaveBeenCalledWith("kaspi", "evt-kaspi-1", LEASE);
  });

  it("quittiert ein noch laufendes Event nicht vorzeitig", async () => {
    mocks.reserve.mockResolvedValue(false);
    mocks.istVerarbeitet.mockResolvedValue(false);
    const response = await POST(request(
      VALID_PAYLOAD,
      { "x-kaspi-signature": "a".repeat(64) },
    ));
    expect(response.status).toBe(503);
    expect(mocks.orderSetPaymentStatus).not.toHaveBeenCalled();
  });

  it("überspringt ein bereits verarbeitetes Event", async () => {
    mocks.reserve.mockResolvedValue(false);
    mocks.istVerarbeitet.mockResolvedValue(true);
    const response = await POST(request(
      VALID_PAYLOAD,
      { "x-kaspi-signature": "a".repeat(64) },
    ));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ duplicate: true });
    expect(mocks.orderSetPaymentStatus).not.toHaveBeenCalled();
  });
});
