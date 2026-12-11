import { query } from "./index";

export interface PaymentProviderRecordRow {
  id: string;
  order_id: string;
  refund_record_id: string | null;
  provider: string;
  payment_method: string | null;
  event_type: string;
  direction: "charge" | "refund" | "adjustment";
  status: string;
  amount_cents: number;
  waehrung: string;
  provider_reference: string | null;
  idempotency_key: string;
  erstellt_am: string;
}

export interface PaymentProviderSummary {
  records: PaymentProviderRecordRow[];
  charged_cents: number;
  refunded_cents: number;
  latest_status: string | null;
}

export async function paymentProviderSummary(orderId: string): Promise<PaymentProviderSummary> {
  const res = await query<PaymentProviderRecordRow>(
    `SELECT id, order_id, refund_record_id, provider, payment_method, event_type, direction,
            status, amount_cents, waehrung, provider_reference, idempotency_key, erstellt_am::text
     FROM sebo.payment_provider_records
     WHERE order_id = $1
     ORDER BY erstellt_am DESC`,
    [orderId],
  );

  return {
    records: res.rows,
    charged_cents: res.rows
      .filter((row) => row.direction === "charge" && (row.status === "paid" || row.status === "partial" || row.status === "succeeded"))
      .reduce((sum, row) => sum + row.amount_cents, 0),
    refunded_cents: res.rows
      .filter((row) => row.direction === "refund" && (row.status === "refunded" || row.status === "succeeded" || row.status === "recorded"))
      .reduce((sum, row) => sum + row.amount_cents, 0),
    latest_status: res.rows[0]?.status ?? null,
  };
}
