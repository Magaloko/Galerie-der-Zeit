import { query } from "./index";

export interface OrderShippingContext {
  order_id: string;
  versandart: string | null;
  versand_cents: number;
  waehrung: string;
  shipping_option_id: string | null;
  shipping_option_name: string | null;
  shipping_option_handle: string | null;
  delivery_profile_id: string | null;
  delivery_profile_name: string | null;
  delivery_profile_handle: string | null;
  provider: string | null;
  fulfillment_provider: string | null;
  service_level: string | null;
  requires_tracking: boolean | null;
}

export async function orderShippingContext(orderId: string): Promise<OrderShippingContext | null> {
  const res = await query<OrderShippingContext>(
    `SELECT o.id AS order_id, o.versandart, o.versand_cents, o.waehrung,
            o.shipping_option_id,
            so.name AS shipping_option_name,
            so.handle AS shipping_option_handle,
            so.delivery_profile_id,
            dp.name AS delivery_profile_name,
            dp.handle AS delivery_profile_handle,
            so.provider,
            so.fulfillment_provider,
            so.service_level,
            so.requires_tracking
     FROM sebo.orders o
     LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
     LEFT JOIN sebo.delivery_profiles dp ON dp.id = so.delivery_profile_id
     WHERE o.id = $1
     LIMIT 1`,
    [orderId],
  );
  return res.rows[0] ?? null;
}
