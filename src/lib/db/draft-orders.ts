import { query, withTransaction } from "./index";
import { orderById, orderErstellenMitClient, orderErstellungNachCommit } from "./orders";
import type { Address, Order } from "@/types/commerce";

export type DraftOrderStatus = "open" | "sent" | "converted" | "cancelled";

export interface DraftOrderItem {
  id: string;
  draft_order_id: string;
  produkt_id: string | null;
  variant_id?: string | null;
  produkt_name: string;
  produkt_slug: string | null;
  produkt_bild_url: string | null;
  menge: number;
  einzelpreis_cents: number;
  rabatt_cents: number;
  tax_rate: number;
  tax_amount_cents: number;
  tax_exempt: boolean;
  zeile_total_cents: number;
  metadata?: Record<string, unknown>;
  erstellt_am: string;
}

export interface DraftOrder {
  id: string;
  draft_number: number;
  lead_id: string | null;
  customer_id: string | null;
  customer_email: string;
  customer_name: string | null;
  status: DraftOrderStatus;
  subtotal_cents: number;
  rabatt_cents: number;
  versand_cents: number;
  tax_total_cents: number;
  total_cents: number;
  waehrung: string;
  billing_address: Address;
  shipping_address: Address;
  versandart: string | null;
  sales_channel_id: string | null;
  shipping_option_id: string | null;
  price_list_id: string | null;
  sales_channel_handle?: string | null;
  shipping_option_name?: string | null;
  price_list_name?: string | null;
  interne_notiz: string | null;
  kunden_notiz: string | null;
  metadata?: Record<string, unknown>;
  converted_order_id: string | null;
  erstellt_von: string | null;
  erstellt_am: string;
  aktualisiert_am: string;
  items?: DraftOrderItem[];
}

export interface DraftOrderCreateInput {
  lead_id?: string | null;
  customer_id?: string | null;
  customer_email: string;
  customer_name?: string | null;
  items: Array<{
    produkt_id: string | null;
    variant_id?: string | null;
    produkt_name: string;
    produkt_slug?: string | null;
    produkt_bild_url?: string | null;
    menge: number;
    einzelpreis_cents: number;
    rabatt_cents?: number;
    tax_rate: number;
    tax_amount_cents: number;
    tax_exempt: boolean;
    zeile_total_cents?: number;
  }>;
  subtotal_cents: number;
  rabatt_cents?: number;
  versand_cents?: number;
  tax_total_cents: number;
  total_cents: number;
  waehrung?: string;
  billing_address: Address;
  shipping_address: Address;
  versandart?: string;
  sales_channel_id?: string | null;
  shipping_option_id?: string | null;
  price_list_id?: string | null;
  interne_notiz?: string | null;
  kunden_notiz?: string | null;
  metadata?: Record<string, unknown>;
  erstellt_von?: string | null;
}

export interface PaginierteDraftOrders {
  items: DraftOrder[];
  gesamt: number;
  seite: number;
  seiten: number;
}

export async function draftOrderErstellen(input: DraftOrderCreateInput): Promise<DraftOrder> {
  return withTransaction(async (client) => {
    const draftRes = await client.query<DraftOrder>(
      `INSERT INTO sebo.draft_orders
         (lead_id, customer_id, customer_email, customer_name, status,
          subtotal_cents, rabatt_cents, versand_cents, tax_total_cents, total_cents, waehrung,
          billing_address, shipping_address, versandart,
          sales_channel_id, shipping_option_id, price_list_id,
          interne_notiz, kunden_notiz, metadata, erstellt_von)
       VALUES ($1,$2,$3,$4,'open',$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13,$14,$15,$16,$17,$18,$19::jsonb,$20)
       RETURNING *`,
      [
        input.lead_id ?? null,
        input.customer_id ?? null,
        input.customer_email.toLowerCase(),
        input.customer_name ?? null,
        input.subtotal_cents,
        input.rabatt_cents ?? 0,
        input.versand_cents ?? 0,
        input.tax_total_cents,
        input.total_cents,
        input.waehrung ?? "KZT",
        JSON.stringify(input.billing_address),
        JSON.stringify(input.shipping_address),
        input.versandart ?? "standard",
        input.sales_channel_id ?? null,
        input.shipping_option_id ?? null,
        input.price_list_id ?? null,
        input.interne_notiz ?? null,
        input.kunden_notiz ?? null,
        JSON.stringify(input.metadata ?? {}),
        input.erstellt_von ?? null,
      ]
    );
    const draft = draftRes.rows[0];

    for (const item of input.items) {
      const lineTotal = item.zeile_total_cents ?? (item.einzelpreis_cents * item.menge - (item.rabatt_cents ?? 0));
      await client.query(
        `INSERT INTO sebo.draft_order_items
           (draft_order_id, produkt_id, variant_id, produkt_name, produkt_slug, produkt_bild_url,
            menge, einzelpreis_cents, rabatt_cents, tax_rate, tax_amount_cents, tax_exempt, zeile_total_cents)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          draft.id,
          item.produkt_id,
          item.variant_id ?? null,
          item.produkt_name,
          item.produkt_slug ?? null,
          item.produkt_bild_url ?? null,
          item.menge,
          item.einzelpreis_cents,
          item.rabatt_cents ?? 0,
          item.tax_rate,
          item.tax_amount_cents,
          item.tax_exempt,
          lineTotal,
        ]
      );
    }

    return draft;
  });
}

export async function draftOrderById(id: string): Promise<DraftOrder | null> {
  const draftRes = await query<DraftOrder>(
    `SELECT d.*,
            sc.handle AS sales_channel_handle,
            so.name   AS shipping_option_name,
            pl.name   AS price_list_name
     FROM sebo.draft_orders d
     LEFT JOIN sebo.sales_channels sc ON sc.id = d.sales_channel_id
     LEFT JOIN sebo.shipping_options so ON so.id = d.shipping_option_id
     LEFT JOIN sebo.price_lists pl ON pl.id = d.price_list_id
     WHERE d.id = $1`,
    [id]
  );
  const draft = draftRes.rows[0];
  if (!draft) return null;
  const itemsRes = await query<DraftOrderItem>(
    `SELECT * FROM sebo.draft_order_items WHERE draft_order_id = $1 ORDER BY erstellt_am`,
    [id]
  );
  return { ...draft, items: itemsRes.rows };
}

export async function draftOrdersListe(params: {
  seite?: number;
  limit?: number;
  status?: DraftOrderStatus | "";
  suche?: string;
}): Promise<PaginierteDraftOrders> {
  const seite = Math.max(1, params.seite ?? 1);
  const limit = Math.min(100, params.limit ?? 20);
  const offset = (seite - 1) * limit;
  const conds: string[] = [];
  const vals: unknown[] = [];
  let idx = 1;

  if (params.status) {
    conds.push(`status = $${idx++}`);
    vals.push(params.status);
  }
  if (params.suche) {
    conds.push(`(customer_email ILIKE $${idx} OR customer_name ILIKE $${idx} OR draft_number::text ILIKE $${idx})`);
    vals.push(`%${params.suche}%`);
    idx++;
  }

  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const [c, d] = await Promise.all([
    query<{ gesamt: number }>(`SELECT COUNT(*)::int AS gesamt FROM sebo.draft_orders ${where}`, vals),
    query<DraftOrder>(
      `SELECT d.*, sc.handle AS sales_channel_handle
       FROM sebo.draft_orders d
       LEFT JOIN sebo.sales_channels sc ON sc.id = d.sales_channel_id
       ${where}
       ORDER BY d.erstellt_am DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...vals, limit, offset]
    ),
  ]);

  const gesamt = c.rows[0]?.gesamt ?? 0;
  return { items: d.rows, gesamt, seite, seiten: Math.ceil(gesamt / limit) };
}

export async function draftOrderStatusSetzen(id: string, status: DraftOrderStatus): Promise<void> {
  const allowedSources: Record<DraftOrderStatus, DraftOrderStatus[]> = {
    open: ["sent"],
    sent: ["open"],
    cancelled: ["open", "sent"],
    converted: [],
  };
  const sources = allowedSources[status];
  if (sources.length === 0) {
    throw new Error(`Ungültiger Draft-Statusübergang zu ${status}`);
  }

  const updated = await query<{ status: DraftOrderStatus }>(
    `UPDATE sebo.draft_orders
     SET status = $1, aktualisiert_am = now()
     WHERE id = $2 AND status = ANY($3::text[])
     RETURNING status`,
    [status, id, sources],
  );
  if (updated.rowCount === 1) return;

  const current = await query<{ status: DraftOrderStatus }>(
    `SELECT status FROM sebo.draft_orders WHERE id = $1`,
    [id],
  );
  if (!current.rows[0]) throw new Error("Draft order nicht gefunden");
  if (current.rows[0].status === status) return;
  throw new Error(`Ungültiger Draft-Statusübergang: ${current.rows[0].status} → ${status}`);
}

export async function draftOrderZuOrder(id: string): Promise<Order> {
  const result = await withTransaction(async (client) => {
    const draftRes = await client.query<DraftOrder>(
      `SELECT * FROM sebo.draft_orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const draft = draftRes.rows[0];
    if (!draft) throw new Error("Draft order nicht gefunden");
    if (draft.status === "converted") {
      if (!draft.converted_order_id) throw new Error("Konvertierter Draft ohne Order-Link");
      return { orderId: draft.converted_order_id, createdOrder: null as Order | null };
    }
    if (draft.status === "cancelled") throw new Error("Stornierter Draft kann nicht konvertiert werden");

    const itemsRes = await client.query<DraftOrderItem>(
      `SELECT * FROM sebo.draft_order_items WHERE draft_order_id = $1 ORDER BY erstellt_am`,
      [id],
    );
    const items = itemsRes.rows;
    if (items.length === 0) throw new Error("Draft order hat keine Positionen");

    const order = await orderErstellenMitClient(client, {
      customer_id: draft.customer_id ?? undefined,
      customer_email: draft.customer_email,
      customer_name: draft.customer_name ?? undefined,
      items: items.map(i => ({
        produkt_id: i.produkt_id,
        variant_id: i.variant_id ?? undefined,
        produkt_name: i.produkt_name,
        produkt_slug: i.produkt_slug ?? undefined,
        produkt_bild_url: i.produkt_bild_url ?? undefined,
        menge: i.menge,
        einzelpreis_cents: i.einzelpreis_cents,
        rabatt_cents: i.rabatt_cents,
        tax_rate: i.tax_rate,
        tax_amount_cents: i.tax_amount_cents,
        tax_exempt: i.tax_exempt,
      })),
      subtotal_cents: draft.subtotal_cents,
      rabatt_cents: draft.rabatt_cents,
      versand_cents: draft.versand_cents,
      tax_total_cents: draft.tax_total_cents,
      total_cents: draft.total_cents,
      waehrung: draft.waehrung,
      billing_address: draft.billing_address,
      shipping_address: draft.shipping_address,
      versandart: draft.versandart ?? undefined,
      sales_channel_id: draft.sales_channel_id ?? undefined,
      shipping_option_id: draft.shipping_option_id ?? undefined,
      price_list_id: draft.price_list_id ?? undefined,
      customer_type: "b2c",
      kunden_notiz: draft.kunden_notiz ?? `Aus Draft Order DRAFT-${String(draft.draft_number).padStart(4, "0")}`,
    });

    await client.query(
      `UPDATE sebo.draft_orders
       SET status = 'converted', converted_order_id = $1, aktualisiert_am = now()
       WHERE id = $2`,
      [order.id, id],
    );
    return { orderId: order.id, createdOrder: order };
  });

  if (result.createdOrder) orderErstellungNachCommit(result.createdOrder);
  const order = await orderById(result.orderId);
  if (!order) throw new Error("Konvertierte Order nicht gefunden");
  return order;
}
