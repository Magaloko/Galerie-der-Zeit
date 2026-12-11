import crypto from "crypto";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import { kaufenGesperrt } from "@/lib/db/feature-flags";

/* ──────────────────────────────────────────────────────────────────────────
 * Kaspi Pay API v2 Client
 *
 * - Lädt TradePointId + ApiKey aus den Admin-Einstellungen.
 * - Wählt Test- oder Produktions-Base-URL je nach payment_kaspi_mode.
 * - Signiert Requests mit HMAC-SHA256 über alphabetisch sortierte Werte.
 * - Bietet createOrder() für den eCommerce-Redirect-Flow.
 * - Bietet verifyWebhookSignature() falls Kaspi einen Webhook-Secret liefert.
 * ────────────────────────────────────────────────────────────────────────── */

const TEST_BASE_URL  = "https://testpay.kaspi.kz/api/v2";
const LIVE_BASE_URL  = "https://pay.kaspi.kz/api/v2";

export interface KaspiOrderParams {
  amount:      number;      // tenge, whole number
  orderId:     string;      // our internal order id / reference
  description: string;
  returnUrl:   string;
  failUrl:     string;
}

export interface KaspiOrderResult {
  paymentUrl: string;
  kaspiOrderId: string;
}

export function kaspiAmountFromCents(totalCents: number): number {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0 || totalCents % 100 !== 0) {
    throw new Error("Kaspi kann diesen Betrag nicht ohne Rundung verarbeiten");
  }
  return totalCents / 100;
}

async function getConfig() {
  const settings = await systemEinstellungenLaden();
  if (!settings.payment_kaspi_enabled) {
    throw new Error("Kaspi Pay ist in den Einstellungen deaktiviert");
  }
  const tradePointId = settings.payment_kaspi_trade_point_id.trim();
  const apiKey       = settings.payment_kaspi_api_key.trim();
  if (!tradePointId || !apiKey) {
    throw new Error("Kaspi Pay TradePointId oder ApiKey fehlt");
  }
  const mode: "test" | "live" = settings.payment_kaspi_mode === "live" ? "live" : "test";
  const baseUrl = mode === "live" ? LIVE_BASE_URL : TEST_BASE_URL;
  return { tradePointId, apiKey, baseUrl, webhookSecret: settings.payment_kaspi_webhook_secret.trim(), mode };
}

export async function kaspiCheckoutBereitschaftPruefen(): Promise<"test" | "live"> {
  if (await kaufenGesperrt()) throw new Error("Kauf ist derzeit gesperrt");
  return (await getConfig()).mode;
}

function generateSignature(params: Record<string, string>, apiKey: string) {
  const sortedValues = Object.keys(params)
    .sort()
    .map(k => params[k])
    .join("");
  return crypto.createHmac("sha256", apiKey).update(sortedValues).digest("hex");
}

export async function createKaspiOrder(params: KaspiOrderParams): Promise<KaspiOrderResult> {
  if (!Number.isSafeInteger(params.amount) || params.amount < 0) {
    throw new Error("Kaspi-Betrag muss eine ganze Tenge-Zahl sein");
  }
  const { tradePointId, apiKey, baseUrl } = await getConfig();

  const bodyParams: Record<string, string> = {
    amount:       String(params.amount),
    description:  params.description,
    failUrl:      params.failUrl,
    orderId:      params.orderId,
    returnUrl:    params.returnUrl,
    tradePointId,
  };

  const signature = generateSignature(bodyParams, apiKey);

  const response = await fetch(`${baseUrl}/orders/create`, {
    method:  "POST",
    headers: {
      "Content-Type":  "application/json",
      "Authorization": `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ ...bodyParams, signature }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Kaspi API ${response.status}: ${text}`);
  }

  const data = await response.json() as { paymentUrl?: string; orderId?: string };
  if (!data.paymentUrl || !data.orderId) {
    throw new Error("Kaspi API-Antwort fehlt paymentUrl/orderId");
  }

  return {
    paymentUrl:   data.paymentUrl,
    kaspiOrderId: data.orderId,
  };
}

/** Webhook-Signatur fail-closed gegen den unveränderten Raw-Body prüfen. */
export async function verifyKaspiWebhookSignature(payload: string, signature: string): Promise<boolean> {
  const { webhookSecret } = await getConfig();
  if (!webhookSecret || !/^[a-fA-F0-9]{64}$/.test(signature)) return false;
  const expected = crypto.createHmac("sha256", webhookSecret).update(payload).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature, "hex"));
}

export { getConfig as _getKaspiConfigForTests };
