import { query } from "./index";

/* ──────────────────────────────────────────────────────────────────────────
 * Besessene Artikel eines Kunden = Bestellpositionen aus bezahlten/versandten/
 * abgeschlossenen Bestellungen. Fundament für die Sammlung-Galerie (Portal) und
 * für Teilprojekt C (Wiederverkauf: besitzbar = wiederverkaufbar).
 * ────────────────────────────────────────────────────────────────────────── */

export interface OwnedItem {
  order_item_id:     string;
  produkt_id:        string | null;   // null wenn Produkt gelöscht (ON DELETE SET NULL)
  produkt_name:      string;
  produkt_slug:      string | null;
  produkt_bild_url:  string | null;
  einzelpreis_cents: number;
  waehrung:          string;
  menge:             number;
  order_id:          string;
  order_status:      string;          // paid | fulfilled | completed
  gekauft_am:        string;          // orders.erstellt_am (ISO)
}

/** Status, die als „besessen" zählen (bezahlt/versandt/abgeschlossen). */
const OWNED_STATUS = "('paid','fulfilled','completed')";

/** Alle besessenen Artikel eines Kunden, neueste zuerst. */
export async function ownedItemsFuerCustomer(customerId: string): Promise<OwnedItem[]> {
  const r = await query<OwnedItem>(
    `SELECT oi.id              AS order_item_id,
            oi.produkt_id      AS produkt_id,
            oi.produkt_name    AS produkt_name,
            oi.produkt_slug    AS produkt_slug,
            oi.produkt_bild_url AS produkt_bild_url,
            oi.einzelpreis_cents AS einzelpreis_cents,
            o.waehrung         AS waehrung,
            oi.menge           AS menge,
            o.id               AS order_id,
            o.status           AS order_status,
            o.erstellt_am      AS gekauft_am
       FROM sebo.order_items oi
       JOIN sebo.orders o ON o.id = oi.order_id
      WHERE o.customer_id = $1
        AND o.status IN ${OWNED_STATUS}
      ORDER BY o.erstellt_am DESC, oi.erstellt_am DESC`,
    [customerId],
  );
  return r.rows;
}

/** Anzahl besessener Artikel (schlank fürs Dashboard). */
export async function ownedItemsAnzahl(customerId: string): Promise<number> {
  const r = await query<{ anzahl: number }>(
    `SELECT COUNT(*)::int AS anzahl
       FROM sebo.order_items oi
       JOIN sebo.orders o ON o.id = oi.order_id
      WHERE o.customer_id = $1
        AND o.status IN ${OWNED_STATUS}`,
    [customerId],
  );
  return r.rows[0]?.anzahl ?? 0;
}
