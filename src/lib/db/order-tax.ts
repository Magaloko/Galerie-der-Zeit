import { query } from "./index";

export interface OrderTaxLineRow {
  id: string;
  order_id: string;
  tax_region_id: string | null;
  tax_region_name: string | null;
  title: string;
  code: string | null;
  rate: number;
  amount_cents: number;
  taxable_cents: number;
  waehrung: string;
  source: string;
  erstellt_am: string;
}

export interface OrderItemTaxLineRow {
  id: string;
  order_id: string;
  order_item_id: string;
  produkt_name: string;
  title: string;
  code: string | null;
  rate: number;
  amount_cents: number;
  taxable_cents: number;
  waehrung: string;
  source: string;
  erstellt_am: string;
}

export interface OrderTaxSummary {
  lines: OrderTaxLineRow[];
  item_lines: OrderItemTaxLineRow[];
  total_tax_cents: number;
  total_taxable_cents: number;
}

export async function orderTaxSummary(orderId: string): Promise<OrderTaxSummary> {
  const [lines, itemLines] = await Promise.all([
    query<OrderTaxLineRow>(
      `SELECT otl.id, otl.order_id, otl.tax_region_id, tr.name AS tax_region_name,
              otl.title, otl.code, otl.rate::float AS rate, otl.amount_cents,
              otl.taxable_cents, otl.waehrung, otl.source, otl.erstellt_am::text
       FROM sebo.order_tax_lines otl
       LEFT JOIN sebo.tax_regions tr ON tr.id = otl.tax_region_id
       WHERE otl.order_id = $1
       ORDER BY otl.rate DESC, otl.erstellt_am DESC`,
      [orderId],
    ),
    query<OrderItemTaxLineRow>(
      `SELECT oitl.id, oitl.order_id, oitl.order_item_id, oi.produkt_name,
              oitl.title, oitl.code, oitl.rate::float AS rate, oitl.amount_cents,
              oitl.taxable_cents, oitl.waehrung, oitl.source, oitl.erstellt_am::text
       FROM sebo.order_item_tax_lines oitl
       JOIN sebo.order_items oi ON oi.id = oitl.order_item_id
       WHERE oitl.order_id = $1
       ORDER BY oi.erstellt_am ASC, oitl.rate DESC`,
      [orderId],
    ),
  ]);

  return {
    lines: lines.rows,
    item_lines: itemLines.rows,
    total_tax_cents: lines.rows.reduce((sum, row) => sum + row.amount_cents, 0),
    total_taxable_cents: lines.rows.reduce((sum, row) => sum + row.taxable_cents, 0),
  };
}
