import { query } from "./index";

export type PaidEffectType = "coupon" | "loyalty_redeem" | "loyalty_credit" | "notification" | "email";

export async function paidEffectReserve(
  orderId: string,
  effectType: PaidEffectType,
): Promise<string | null> {
  const result = await query<{ lease_token: string }>(
    `UPDATE sebo.order_paid_effects
        SET status = 'processing',
            lease_token = gen_random_uuid(),
            lease_expires_at = now() + interval '5 minutes',
            attempts = attempts + 1,
            last_error = null,
            updated_at = now()
      WHERE order_id = $1
        AND effect_type = $2
        AND (
          status IN ('pending', 'failed')
          OR (status = 'processing' AND lease_expires_at < now())
        )
      RETURNING lease_token`,
    [orderId, effectType],
  );
  return result.rows[0]?.lease_token ?? null;
}

export async function paidEffectComplete(
  orderId: string,
  effectType: PaidEffectType,
  leaseToken: string,
): Promise<void> {
  const result = await query(
    `UPDATE sebo.order_paid_effects
        SET status = 'completed',
            completed_at = now(),
            lease_expires_at = null,
            updated_at = now()
      WHERE order_id = $1
        AND effect_type = $2
        AND status = 'processing'
        AND lease_token = $3::uuid`,
    [orderId, effectType, leaseToken],
  );
  if (result.rowCount !== 1) {
    throw new Error(`Paid-Effect ${orderId}/${effectType} verlor seinen Lease`);
  }
}

export async function paidEffectFail(
  orderId: string,
  effectType: PaidEffectType,
  leaseToken: string,
  error: unknown,
): Promise<void> {
  const result = await query(
    `UPDATE sebo.order_paid_effects
        SET status = 'failed',
            lease_token = null,
            lease_expires_at = null,
            last_error = $4,
            updated_at = now()
      WHERE order_id = $1
        AND effect_type = $2
        AND status = 'processing'
        AND lease_token = $3::uuid`,
    [orderId, effectType, leaseToken, error instanceof Error ? error.message : String(error)],
  );
  if (result.rowCount !== 1) {
    throw new Error(`Paid-Effect ${orderId}/${effectType} konnte nicht fail-closed freigegeben werden`);
  }
}

export async function offenePaidEffectOrderIds(limit = 50): Promise<string[]> {
  const result = await query<{ order_id: string }>(
    `SELECT DISTINCT order_id
       FROM sebo.order_paid_effects
      WHERE status IN ('pending', 'failed')
         OR (status = 'processing' AND lease_expires_at < now())
      ORDER BY order_id
      LIMIT $1`,
    [Math.max(1, Math.min(limit, 200))],
  );
  return result.rows.map(row => row.order_id);
}
