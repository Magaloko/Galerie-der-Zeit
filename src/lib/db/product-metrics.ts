import { query } from "./index";

export interface ProductMetricsSummary {
  total_views: number;
  views_7d: number;
  views_30d: number;
  tracked_products: number;
  open_inquiries: number;
}

export interface ProductViewMetric {
  produkt_id: string;
  name: string;
  slug: string;
  views_total: number;
  views_7d: number;
  views_30d: number;
  unique_sessions_30d: number;
  inquiries_open: number;
  last_viewed_at: string | null;
}

export interface ProductInquiryMetric {
  id: string;
  produkt_id: string | null;
  produkt_name: string | null;
  produkt_slug: string | null;
  kontakt_name: string | null;
  kontakt_email: string | null;
  betreff: string | null;
  vorschau: string | null;
  quelle: string;
  status: string;
  erstellt_am: string;
}

export interface ProductMetricsDashboard {
  summary: ProductMetricsSummary;
  top_products: ProductViewMetric[];
  recent_inquiries: ProductInquiryMetric[];
}

export async function logProductView(input: {
  produkt_id: string;
  session_hash?: string | null;
  source?: "website" | "telegram" | "instagram" | "whatsapp" | "admin" | "other";
  referrer?: string | null;
  user_agent?: string | null;
  ip_hash?: string | null;
}): Promise<boolean> {
  const result = await query<{ logged: boolean }>(
    `SELECT sebo.fn_log_product_view($1::uuid, $2::text, $3::varchar, $4::text, $5::text, $6::text) AS logged`,
    [
      input.produkt_id,
      input.session_hash ?? null,
      input.source ?? "website",
      input.referrer ?? null,
      input.user_agent ?? null,
      input.ip_hash ?? null,
    ]
  );
  return result.rows[0]?.logged ?? false;
}

export async function productMetricsDashboard(limit = 8): Promise<ProductMetricsDashboard> {
  const [summaryRes, topRes, inquiryRes] = await Promise.all([
    query<ProductMetricsSummary>(`
      SELECT
        (SELECT COUNT(*)::int FROM sebo.product_views) AS total_views,
        (SELECT COUNT(*)::int FROM sebo.product_views WHERE viewed_at >= now() - interval '7 days') AS views_7d,
        (SELECT COUNT(*)::int FROM sebo.product_views WHERE viewed_at >= now() - interval '30 days') AS views_30d,
        (SELECT COUNT(DISTINCT produkt_id)::int FROM sebo.product_views) AS tracked_products,
        (SELECT COUNT(*)::int FROM sebo.leads
          WHERE produkt_id IS NOT NULL AND status NOT IN ('beantwortet','archiviert','verloren')) AS open_inquiries
    `),
    query<ProductViewMetric>(`
      WITH view_stats AS (
        SELECT
          produkt_id,
          COUNT(*)::int AS views_total,
          COUNT(*) FILTER (WHERE viewed_at >= now() - interval '7 days')::int AS views_7d,
          COUNT(*) FILTER (WHERE viewed_at >= now() - interval '30 days')::int AS views_30d,
          COUNT(DISTINCT session_hash) FILTER (
            WHERE viewed_at >= now() - interval '30 days' AND session_hash IS NOT NULL
          )::int AS unique_sessions_30d,
          MAX(viewed_at) AS last_viewed_at
        FROM sebo.product_views
        GROUP BY produkt_id
      ), inquiry_stats AS (
        SELECT produkt_id, COUNT(*)::int AS inquiries_open
        FROM sebo.leads
        WHERE produkt_id IS NOT NULL AND status NOT IN ('beantwortet','archiviert','verloren')
        GROUP BY produkt_id
      )
      SELECT
        p.id AS produkt_id,
        p.name,
        p.slug,
        vs.views_total,
        vs.views_7d,
        vs.views_30d,
        vs.unique_sessions_30d,
        COALESCE(iq.inquiries_open, 0)::int AS inquiries_open,
        vs.last_viewed_at::text
      FROM view_stats vs
      JOIN sebo.produkte p ON p.id = vs.produkt_id
      LEFT JOIN inquiry_stats iq ON iq.produkt_id = p.id
      ORDER BY vs.views_30d DESC, vs.views_total DESC, vs.last_viewed_at DESC
      LIMIT $1
    `, [limit]),
    query<ProductInquiryMetric>(`
      SELECT
        l.id,
        l.produkt_id,
        p.name AS produkt_name,
        p.slug AS produkt_slug,
        l.kontakt_name,
        l.kontakt_email,
        l.betreff,
        l.vorschau,
        l.quelle,
        l.status,
        l.erstellt_am::text
      FROM sebo.leads l
      LEFT JOIN sebo.produkte p ON p.id = l.produkt_id
      WHERE l.produkt_id IS NOT NULL
        AND l.status NOT IN ('beantwortet','archiviert','verloren')
      ORDER BY l.erstellt_am DESC
      LIMIT $1
    `, [limit]),
  ]);

  return {
    summary: summaryRes.rows[0] ?? {
      total_views: 0,
      views_7d: 0,
      views_30d: 0,
      tracked_products: 0,
      open_inquiries: 0,
    },
    top_products: topRes.rows,
    recent_inquiries: inquiryRes.rows,
  };
}
