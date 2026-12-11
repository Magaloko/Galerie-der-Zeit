import { query } from "@/lib/db";

export type VisitorDays = 7 | 30 | 90;
export function visitorDays(value: unknown): VisitorDays {
  return value === "7" || value === 7 ? 7 : value === "90" || value === 90 ? 90 : 30;
}
export interface VisitCounts { views: number; visitors: number; sessions: number; bot_starts: number }
export interface VisitorAnalytics {
  totals: VisitCounts;
  daily: (VisitCounts & { day: string })[];
  channels: { channel: string; views: number; visitors: number; sessions: number }[];
  pages: { path: string; views: number }[];
  sources: { source: string; views: number }[];
  recent: { id: string; at: string; action: string; path: string | null; channel: string | null; name: string | null; phone: string | null; username: string | null }[];
}

// The authenticated ingestion endpoint owns customer_id and verified Telegram fields.
// Never join a client-supplied visitor_id/telegram_id to customer contact records.
const scopedEvents = `WITH bounds AS (
  SELECT (now() AT TIME ZONE 'Asia/Almaty')::date - ($1::int - 1) AS start_day,
         (now() AT TIME ZONE 'Asia/Almaty')::date AS end_day
), events AS (
  SELECT e.*, (e.erstellt_am AT TIME ZONE 'Asia/Almaty')::date AS day,
    CASE WHEN e.typ = 'page_viewed' THEN COALESCE(e.customer_id::text,
      CASE WHEN e.quelle='telegram' AND NULLIF(e.daten->>'telegram_id','') IS NOT NULL THEN 'tg:' || (e.daten->>'telegram_id') END,
      NULLIF(e.daten->>'visitor_id','')) END AS visitor,
    CASE WHEN e.typ = 'page_viewed' THEN NULLIF(e.daten->>'session_id','') END AS session,
    CASE WHEN e.typ = 'page_viewed' THEN LEFT(e.daten->>'path', 300) END AS path,
    CASE WHEN e.typ = 'page_viewed' THEN COALESCE(NULLIF(LEFT(e.daten->>'source',100),''),'direct') END AS source
  FROM sebo.crm_events e CROSS JOIN bounds b
  WHERE e.erstellt_am >= (b.start_day::timestamp AT TIME ZONE 'Asia/Almaty')
    AND e.erstellt_am < ((b.end_day + 1)::timestamp AT TIME ZONE 'Asia/Almaty')
    AND (e.typ <> 'bot_started' OR e.quelle = 'telegram')
)`;
const counts = `COUNT(*) FILTER (WHERE typ='page_viewed')::int AS views,
  COUNT(DISTINCT visitor)::int AS visitors, COUNT(DISTINCT session)::int AS sessions,
  COUNT(*) FILTER (WHERE typ='bot_started')::int AS bot_starts`;

export async function loadVisitorAnalytics(period: VisitorDays = 30): Promise<VisitorAnalytics> {
  const days = visitorDays(period);
  const result = await query<{ report: VisitorAnalytics }>(`${scopedEvents},
    totals AS (SELECT ${counts} FROM events),
    daily_counts AS (SELECT day, ${counts} FROM events GROUP BY day),
    daily AS (SELECT d::date::text AS day, COALESCE(c.views,0) AS views,
      COALESCE(c.visitors,0) AS visitors, COALESCE(c.sessions,0) AS sessions, COALESCE(c.bot_starts,0) AS bot_starts
      FROM bounds b CROSS JOIN LATERAL generate_series(b.start_day::timestamp,b.end_day::timestamp,interval '1 day') d
      LEFT JOIN daily_counts c ON c.day=d::date ORDER BY d),
    channels AS (SELECT quelle AS channel, COUNT(*)::int AS views, COUNT(DISTINCT visitor)::int AS visitors,
      COUNT(DISTINCT session)::int AS sessions FROM events WHERE typ='page_viewed' GROUP BY quelle ORDER BY views DESC),
    pages AS (SELECT path,COUNT(*)::int AS views FROM events WHERE typ='page_viewed' AND path IS NOT NULL
      GROUP BY path ORDER BY views DESC,path LIMIT 10),
    sources AS (SELECT source,COUNT(*)::int AS views FROM events WHERE typ='page_viewed'
      GROUP BY source ORDER BY views DESC,source LIMIT 10),
    recent AS (SELECT e.id::text AS id,e.erstellt_am AS at,e.typ AS action,e.path,e.quelle AS channel,
      COALESCE(NULLIF(LEFT(concat_ws(' ',c.vorname,c.nachname),160),''),
        CASE WHEN e.quelle='telegram' AND e.typ IN ('bot_started','page_viewed') THEN LEFT(e.daten->>'telegram_name',160) END) AS name,
      LEFT(c.telefon,40) AS phone,
      COALESCE(LEFT(c.telegram_username,64),CASE WHEN e.quelle='telegram' AND e.typ IN ('bot_started','page_viewed')
        THEN LEFT(e.daten->>'telegram_username',64) END) AS username
      FROM events e LEFT JOIN sebo.customers c ON c.id=e.customer_id
      ORDER BY e.erstellt_am DESC,e.id DESC LIMIT 40)
    SELECT json_build_object('totals',(SELECT row_to_json(t) FROM totals t),
      'daily',(SELECT COALESCE(json_agg(d),'[]'::json) FROM daily d),
      'channels',(SELECT COALESCE(json_agg(c),'[]'::json) FROM channels c),
      'pages',(SELECT COALESCE(json_agg(p),'[]'::json) FROM pages p),
      'sources',(SELECT COALESCE(json_agg(s),'[]'::json) FROM sources s),
      'recent',(SELECT COALESCE(json_agg(r),'[]'::json) FROM recent r)) AS report`, [days]);
  if (!result.rows[0]?.report) throw new Error("Visitor analytics unavailable");
  return result.rows[0].report;
}

export async function loadYesterdayVisitorStats(): Promise<VisitCounts> {
  const result = await query<VisitCounts>(`${scopedEvents} SELECT ${counts} FROM events
    WHERE day=(now() AT TIME ZONE 'Asia/Almaty')::date - 1`, [2]);
  if (!result.rows[0]) throw new Error("Visitor analytics unavailable");
  return result.rows[0];
}
