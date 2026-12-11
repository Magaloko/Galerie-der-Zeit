import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.fn();
const prepareMock = vi.fn();
vi.mock("../db", () => ({
  query: (...args: unknown[]) => queryMock(...args),
}));
vi.mock("../db/telegram-checkout", () => {
  class TelegramCheckoutPreparationError extends Error {
    constructor(readonly code: string, message: string) {
      super(message);
    }
  }
  return {
    TelegramCheckoutPreparationError,
    telegramCheckoutOrderVorbereiten: (...args: unknown[]) => prepareMock(...args),
  };
});

import { validateTelegramPayment } from "../telegram/payment-validation";
import type { TelegramPreCheckoutQuery } from "../telegram/client";

const CUSTOMER_ID = "11111111-1111-4111-8111-111111111111";
const PRODUCT_ID = "22222222-2222-4222-8222-222222222222";
const SESSION_ID = "33333333-3333-4333-8333-333333333333";
const TELEGRAM_CHARGE_ID = "tg-charge-1";
const PROVIDER_CHARGE_ID = "provider-charge-1";

function preCheckout(overrides: Partial<TelegramPreCheckoutQuery> = {}): TelegramPreCheckoutQuery {
  return {
    id: "pre-1",
    from: { id: 777, is_bot: false, first_name: "Mo" },
    currency: "KZT",
    total_amount: 25_000,
    invoice_payload: JSON.stringify({ cid: CUSTOMER_ID, items: [[PRODUCT_ID, 1]] }),
    ...overrides,
  };
}

beforeEach(() => {
  queryMock.mockReset();
  prepareMock.mockReset().mockResolvedValue({ id: "prepared-order" });
  queryMock
    .mockResolvedValueOnce({ rows: [{ id: CUSTOMER_ID, telegram_chat_id: 777 }] })
    .mockResolvedValueOnce({
      rows: [{
        id: PRODUCT_ID,
        preis: "250",
        lagerbestand: 1,
        verkauft: false,
        waehrung: "KZT",
      }],
    });
});

describe("validateTelegramPayment", () => {
  it("akzeptiert nur Betrag, Währung, Kunde und Bestand aus der DB für einen bereits belasteten Legacy-Retry", async () => {
    await expect(validateTelegramPayment({
      ...preCheckout(),
      telegramUserId: 777,
      allowRetryableSession: true,
    })).resolves.toMatchObject({ ok: true });
    expect(queryMock).toHaveBeenCalledTimes(2);
  });

  it("blockiert einen abweichenden Telegram-Gesamtbetrag", async () => {
    await expect(validateTelegramPayment({
      ...preCheckout({ total_amount: 24_999 }),
      telegramUserId: 777,
      allowRetryableSession: true,
    })).resolves.toMatchObject({
      ok: false,
      code: "amount-mismatch",
    });
  });

  it("blockiert verkaufte oder nicht ausreichend verfügbare Produkte", async () => {
    queryMock.mockReset();
    queryMock
      .mockResolvedValueOnce({ rows: [{ id: CUSTOMER_ID, telegram_chat_id: 777 }] })
      .mockResolvedValueOnce({
        rows: [{ id: PRODUCT_ID, preis: "250", lagerbestand: 0, verkauft: true, waehrung: "KZT" }],
      });

    await expect(validateTelegramPayment({
      ...preCheckout(),
      telegramUserId: 777,
      allowRetryableSession: true,
    })).resolves.toMatchObject({
      ok: false,
      code: "unavailable",
    });
  });

  it("blockiert Payloads, die nicht zum Telegram-Nutzer gehören", async () => {
    queryMock.mockReset();
    queryMock.mockResolvedValueOnce({ rows: [{ id: CUSTOMER_ID, telegram_chat_id: 999 }] });

    await expect(validateTelegramPayment({
      ...preCheckout(),
      telegramUserId: 777,
      allowRetryableSession: true,
    })).resolves.toMatchObject({
      ok: false,
      code: "customer-mismatch",
    });
  });

  it("blockiert alte Legacy-Invoices vor einer neuen Providerbelastung", async () => {
    queryMock.mockReset();
    await expect(validateTelegramPayment({ ...preCheckout(), telegramUserId: 777 })).resolves.toMatchObject({
      ok: false,
      code: "legacy-checkout-unsafe",
    });
    expect(queryMock).not.toHaveBeenCalled();
  });

  it("akzeptiert eine passende aktive Checkout-Session", async () => {
    queryMock.mockReset();
    queryMock.mockResolvedValueOnce({ rows: [{
      id: SESSION_ID,
      customer_id: CUSTOMER_ID,
      telegram_chat_id: 777,
      status: "pending",
      currency: "KZT",
      total_cents: 25_000,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    }] });

    await expect(validateTelegramPayment({
      ...preCheckout({ invoice_payload: JSON.stringify({ sid: SESSION_ID }) }),
      telegramUserId: 777,
    })).resolves.toEqual({ ok: true, payload: { sid: SESSION_ID } });
    expect(prepareMock).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: SESSION_ID,
      telegramUserId: 777,
      currency: "KZT",
      totalAmount: 25_000,
    }));
  });

  it.each(["paid", "failed", "expired"])("blockiert Sessionstatus %s", async (status) => {
    queryMock.mockReset();
    queryMock.mockResolvedValueOnce({ rows: [{
      id: SESSION_ID, customer_id: CUSTOMER_ID, telegram_chat_id: 777,
      status, currency: "KZT", total_cents: 25_000,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    }] });

    await expect(validateTelegramPayment({
      ...preCheckout({ invoice_payload: JSON.stringify({ sid: SESSION_ID }) }),
      telegramUserId: 777,
    })).resolves.toMatchObject({ ok: false, code: "session-status" });
  });

  it.each(["processing", "failed", "paid"])("erlaubt Sessionstatus %s ausschließlich für passenden successful-payment-Retry", async (status) => {
    queryMock.mockReset();
    queryMock.mockResolvedValueOnce({ rows: [{
      id: SESSION_ID, customer_id: CUSTOMER_ID, telegram_chat_id: 777,
      status, currency: "KZT", total_cents: 25_000,
      telegram_payment_charge_id: TELEGRAM_CHARGE_ID,
      provider_payment_charge_id: PROVIDER_CHARGE_ID,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    }] });

    await expect(validateTelegramPayment({
      ...preCheckout({ invoice_payload: JSON.stringify({ sid: SESSION_ID }) }),
      telegramUserId: 777,
      allowRetryableSession: true,
      telegramPaymentChargeId: TELEGRAM_CHARGE_ID,
      providerPaymentChargeId: PROVIDER_CHARGE_ID,
    })).resolves.toEqual({ ok: true, payload: { sid: SESSION_ID } });
  });

  it("blockiert paid-Replay mit abweichenden Charge-IDs", async () => {
    queryMock.mockReset();
    queryMock.mockResolvedValueOnce({ rows: [{
      id: SESSION_ID, customer_id: CUSTOMER_ID, telegram_chat_id: 777,
      status: "paid", currency: "KZT", total_cents: 25_000,
      telegram_payment_charge_id: TELEGRAM_CHARGE_ID,
      provider_payment_charge_id: PROVIDER_CHARGE_ID,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    }] });

    await expect(validateTelegramPayment({
      ...preCheckout({ invoice_payload: JSON.stringify({ sid: SESSION_ID }) }),
      telegramUserId: 777,
      allowRetryableSession: true,
      telegramPaymentChargeId: "other-tg-charge",
      providerPaymentChargeId: PROVIDER_CHARGE_ID,
    })).resolves.toMatchObject({ ok: false, code: "session-charge-mismatch" });
  });

  it.each(["pending", "failed"])("erlaubt abgelaufene Session %s nach bereits erfasster Zahlung", async (status) => {
    queryMock.mockReset();
    queryMock.mockResolvedValueOnce({ rows: [{
      id: SESSION_ID, customer_id: CUSTOMER_ID, telegram_chat_id: 777,
      status, currency: "KZT", total_cents: 25_000,
      telegram_payment_charge_id: status === "failed" ? TELEGRAM_CHARGE_ID : null,
      provider_payment_charge_id: status === "failed" ? PROVIDER_CHARGE_ID : null,
      expires_at: new Date(Date.now() - 1_000).toISOString(),
    }] });

    await expect(validateTelegramPayment({
      ...preCheckout({ invoice_payload: JSON.stringify({ sid: SESSION_ID }) }),
      telegramUserId: 777,
      allowRetryableSession: true,
      telegramPaymentChargeId: TELEGRAM_CHARGE_ID,
      providerPaymentChargeId: PROVIDER_CHARGE_ID,
    })).resolves.toEqual({ ok: true, payload: { sid: SESSION_ID } });
  });

  it("blockiert eine abgelaufene Checkout-Session", async () => {
    queryMock.mockReset();
    queryMock.mockResolvedValueOnce({ rows: [{
      id: SESSION_ID, customer_id: CUSTOMER_ID, telegram_chat_id: 777,
      status: "pending", currency: "KZT", total_cents: 25_000,
      expires_at: new Date(Date.now() - 1_000).toISOString(),
    }] });

    await expect(validateTelegramPayment({
      ...preCheckout({ invoice_payload: JSON.stringify({ sid: SESSION_ID }) }),
      telegramUserId: 777,
    })).resolves.toMatchObject({ ok: false, code: "session-expired" });
  });

  it.each([
    ["customer-mismatch", { telegramUserId: 778 }],
    ["currency-mismatch", { currency: "EUR" }],
    ["amount-mismatch", { total_amount: 25_001 }],
  ] as const)("blockiert Sessionabweichung %s", async (code, overrides) => {
    queryMock.mockReset();
    queryMock.mockResolvedValueOnce({ rows: [{
      id: SESSION_ID, customer_id: CUSTOMER_ID, telegram_chat_id: 777,
      status: "pending", currency: "KZT", total_cents: 25_000,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    }] });

    await expect(validateTelegramPayment({
      ...preCheckout({ invoice_payload: JSON.stringify({ sid: SESSION_ID }), ...overrides }),
      telegramUserId: "telegramUserId" in overrides ? overrides.telegramUserId : 777,
    })).resolves.toMatchObject({ ok: false, code });
  });
});
