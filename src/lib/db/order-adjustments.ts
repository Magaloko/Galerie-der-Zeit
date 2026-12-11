import { query } from "./index";

export interface OrderAdjustmentRow {
  id: string;
  order_id: string;
  coupon_id: string | null;
  campaign_id: string | null;
  campaign_name: string | null;
  type: "promotion" | "manual" | "shipping" | "tax" | "loyalty" | "other";
  code: string | null;
  description: string | null;
  amount_cents: number;
  waehrung: string;
  source: string;
  source_key: string;
  erstellt_am: string;
  item_count: number;
  item_amount_cents: number;
}

export interface OrderItemAdjustmentRow {
  id: string;
  order_id: string;
  order_item_id: string;
  order_adjustment_id: string | null;
  produkt_name: string | null;
  type: "promotion" | "manual" | "item_discount" | "loyalty" | "other";
  code: string | null;
  description: string | null;
  amount_cents: number;
  waehrung: string;
  source: string;
  erstellt_am: string;
}

export interface OrderAdjustmentsSummary {
  adjustments: OrderAdjustmentRow[];
  item_adjustments: OrderItemAdjustmentRow[];
  total_adjustment_cents: number;
  total_item_adjustment_cents: number;
}

export async function orderAdjustmentsSummary(orderId: string): Promise<OrderAdjustmentsSummary> {
  const [adjustments, itemAdjustments] = await Promise.all([
    query<OrderAdjustmentRow>(
      `SELECT oa.id, oa.order_id, oa.coupon_id, oa.campaign_id, pc.name AS campaign_name,
              oa.type, oa.code, oa.description, oa.amount_cents, oa.waehrung,
              oa.source, oa.source_key, oa.erstellt_am::text,
              COALESCE(COUNT(oia.id), 0)::int AS item_count,
              COALESCE(SUM(oia.amount_cents), 0)::int AS item_amount_cents
       FROM sebo.order_adjustments oa
       LEFT JOIN sebo.promotion_campaigns pc ON pc.id = oa.campaign_id
       LEFT JOIN sebo.order_item_adjustments oia ON oia.order_adjustment_id = oa.id
       WHERE oa.order_id = $1
       GROUP BY oa.id, pc.name
       ORDER BY oa.erstellt_am DESC`,
      [orderId],
    ),
    query<OrderItemAdjustmentRow>(
      `SELECT oia.id, oia.order_id, oia.order_item_id, oia.order_adjustment_id,
              oi.produkt_name, oia.type, oia.code, oia.description, oia.amount_cents,
              oia.waehrung, oia.source, oia.erstellt_am::text
       FROM sebo.order_item_adjustments oia
       LEFT JOIN sebo.order_items oi ON oi.id = oia.order_item_id
       WHERE oia.order_id = $1
       ORDER BY oia.erstellt_am DESC`,
      [orderId],
    ),
  ]);

  return {
    adjustments: adjustments.rows,
    item_adjustments: itemAdjustments.rows,
    total_adjustment_cents: adjustments.rows.reduce((sum, row) => sum + row.amount_cents, 0),
    total_item_adjustment_cents: itemAdjustments.rows.reduce((sum, row) => sum + row.amount_cents, 0),
  };
}
