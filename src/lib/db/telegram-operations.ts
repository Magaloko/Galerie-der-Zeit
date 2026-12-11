import { query } from "./index";

/** Currency totals are deliberately not added together. Business day: Almaty. */
export async function telegramDailyRevenue() {
  return (await query<{ waehrung: string; total_cents: number }>(`
    SELECT waehrung, SUM(total_cents)::bigint AS total_cents
    FROM sebo.orders
    WHERE bezahlt_am IS NOT NULL AND status NOT IN ('cancelled', 'refunded')
      AND (bezahlt_am AT TIME ZONE 'Asia/Almaty')::date = (now() AT TIME ZONE 'Asia/Almaty')::date
    GROUP BY waehrung ORDER BY waehrung
  `)).rows;
}

export interface TelegramAdminTileCounts {
  active_products: number;
  draft_products: number;
  ig_total: number;
  ig_uncategorized: number;
  vip_open: number;
}

export const EMPTY_TELEGRAM_TILE_COUNTS: TelegramAdminTileCounts = {
  active_products: 0,
  draft_products: 0,
  ig_total: 0,
  ig_uncategorized: 0,
  vip_open: 0,
};

/** Compact live counts for the 8 daily tiles on /tg/admin (single DB round-trip). */
export async function telegramAdminTileCounts(): Promise<TelegramAdminTileCounts> {
  const r = await query<TelegramAdminTileCounts>(`
    SELECT
      (SELECT COUNT(*)::int FROM sebo.produkte
         WHERE aktiv = true AND verkauft = false)                              AS active_products,
      (SELECT COUNT(*)::int FROM sebo.produkte
         WHERE aktiv = false AND verkauft = false)                             AS draft_products,
      (SELECT COUNT(*)::int FROM sebo.instagram_posts
         WHERE aktiv = true)                                                   AS ig_total,
      (SELECT COUNT(*)::int FROM sebo.instagram_posts
         WHERE aktiv = true AND kategorie_id IS NULL)                          AS ig_uncategorized,
      (SELECT COUNT(*)::int FROM sebo.tasks t
         JOIN sebo.vip_interests i ON i.id = t.vip_interest_id
         WHERE i.withdrawn_at IS NULL AND t.status IN ('offen','in_arbeit'))   AS vip_open
  `);
  return r.rows[0] ?? EMPTY_TELEGRAM_TILE_COUNTS;
}

