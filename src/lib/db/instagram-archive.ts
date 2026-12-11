import { query } from "./index";
import { generateSlug } from "@/lib/utils/slug";
import {
  formatInstagramCategoryName,
  INSTAGRAM_SUBCAT_SEP,
  parseInstagramCategoryName,
} from "@/lib/utils/instagram-categories";

/* ──────────────────────────────────────────────────────────────────────────
 * Instagram-Archiv — DB-Layer.
 *
 * Eigene Kategorien (getrennt von Produkt-Kategorien) + Posts mit kanonischem
 * Permalink/Shortcode und optionaler Produkt-Verknüpfung. Public-Queries geben
 * nur aktive Einträge zurück; Admin-Queries alles.
 * ────────────────────────────────────────────────────────────────────────── */

export interface InstagramKategorie {
  id:          number;
  name:        string;
  slug:        string;
  sortierung:  number;
  aktiv:       boolean;
  erstellt_am: string;
  anzahl?:     number;   // Post-Count (nur in einigen Queries)
}

export interface InstagramPost {
  id:                string;
  permalink:         string;
  shortcode:         string;
  typ:               "p" | "reel" | "tv" | "story";
  kategorie_id:      number | null;
  produkt_id:        string | null;
  brand_id:          string | null;
  titel:             string | null;
  sortierung:        number;
  aktiv:             boolean;
  erstellt_am:       string;
  kanal_gepostet_am: string | null;
  thumbnail_url:     string | null;
  telegram_video_file_id?: string | null;
  // joined
  kategorie_name?:   string | null;
  kategorie_slug?:   string | null;
  produkt_slug?:     string | null;
  produkt_name?:     string | null;
  produkt_bild_url?: string | null;   // Hauptbild des verknüpften Produkts (Fallback-Cover)
  produkt_preis?:    number | null;
  produkt_waehrung?: string | null;
  brand_name?:       string | null;
}

export interface InstagramPublicFilter {
  kategorie?:     string;
  typ?:           "p" | "reel" | "tv" | "story";
  suche?:         string;
  nurVerfuegbar?: boolean;
  limit?:         number;
  offset?:        number;
}

export interface InstagramPublicPage {
  items:            InstagramPost[];
  gesamt:           number;
  hatMehr:          boolean;
  typCounts:        { alle: number; reel: number; p: number; story?: number };
  verfuegbarAnzahl: number;
}

// ── Public ──────────────────────────────────────────────────────────────────

/**
 * Aktive Kategorien mit eigenen Posts > 0 ODER aktive Hauptkategorien, deren
 * Unterkategorien aktive Posts haben — für den 2-Ebenen-Filter in der Лента.
 */
export async function instagramKategorienPublic(): Promise<InstagramKategorie[]> {
  const r = await query<InstagramKategorie>(
    `SELECT k.id, k.name, k.slug, k.sortierung, k.aktiv, k.erstellt_am,
            COUNT(p.id)::int AS anzahl
       FROM sebo.instagram_kategorien k
       LEFT JOIN sebo.instagram_posts p
         ON p.kategorie_id = k.id AND p.aktiv = true
      WHERE k.aktiv = true
      GROUP BY k.id
      HAVING COUNT(p.id) > 0
          OR EXISTS (
            SELECT 1
              FROM sebo.instagram_kategorien ch
              JOIN sebo.instagram_posts cp
                ON cp.kategorie_id = ch.id AND cp.aktiv = true
             WHERE ch.aktiv = true
               AND starts_with(ch.name, k.name || $1)
          )
      ORDER BY k.sortierung, k.name`,
    [INSTAGRAM_SUBCAT_SEP],
  );
  return r.rows;
}

function buildPublicFilterSql(params: InstagramPublicFilter) {
  const conds = ["p.aktiv = true"];
  const vals: unknown[] = [];
  let idx = 1;
  if (params.kategorie) {
    // Trifft exakt die Kategorie ODER alle Unterkategorien ("<Elternname> › ...")
    // wenn eine Hauptkategorie gewählt wurde.
    conds.push(
      `(k.slug = $${idx} OR starts_with(k.name, (SELECT pk.name || $${idx + 1} FROM sebo.instagram_kategorien pk WHERE pk.slug = $${idx} LIMIT 1)))`,
    );
    vals.push(params.kategorie, INSTAGRAM_SUBCAT_SEP);
    idx += 2;
  }
  if (params.typ === "reel") {
    conds.push(`p.typ = 'reel'`);
  } else if (params.typ === "p") {
    conds.push(`p.typ IN ('p', 'tv')`);
  } else if (params.typ === "story") {
    conds.push(`p.typ = 'story'`);
  } else if (params.typ === "tv") {
    conds.push(`p.typ = 'tv'`);
  }
  if (params.nurVerfuegbar) {
    conds.push(`pr.id IS NOT NULL`);
  }
  const suche = params.suche?.trim();
  if (suche) {
    const escaped = suche.replace(/[\\%_]/g, "\\$&");
    conds.push(
      `(p.titel ILIKE $${idx} ESCAPE '\\' OR k.name ILIKE $${idx} ESCAPE '\\' OR b.name ILIKE $${idx} ESCAPE '\\' OR pr.name ILIKE $${idx} ESCAPE '\\')`,
    );
    vals.push(`%${escaped}%`);
    idx++;
  }
  return { conds, vals, nextIdx: idx };
}

const PUBLIC_FROM_SQL = `
       FROM sebo.instagram_posts p
       LEFT JOIN sebo.instagram_kategorien k ON k.id = p.kategorie_id
       LEFT JOIN sebo.brands b ON b.id = p.brand_id
       LEFT JOIN sebo.produkte pr ON pr.id = p.produkt_id
         AND pr.aktiv = true AND pr.lagerbestand > 0 AND pr.verkauft = false
         AND pr.veroeffentlicht_am IS NOT NULL AND pr.b2c_mode != 'hidden'`;

/** Aktive Posts, optional nach Kategorie-Slug, Typ, Suche, Verfügbarkeit gefiltert + optional limitiert. */
export async function instagramPostsPublic(params: InstagramPublicFilter = {}): Promise<InstagramPost[]> {
  const { conds, vals, nextIdx } = buildPublicFilterSql(params);
  let idx = nextIdx;
  let limitSql = "";
  if (params.limit && Number.isFinite(params.limit)) {
    limitSql = ` LIMIT $${idx++}`;
    vals.push(Math.min(100, Math.max(1, Math.floor(params.limit))));
  }
  let offsetSql = "";
  if (params.offset && Number.isFinite(params.offset) && params.offset > 0) {
    offsetSql = ` OFFSET $${idx++}`;
    vals.push(Math.floor(params.offset));
  }
  const r = await query<InstagramPost>(
    `SELECT p.id, p.permalink, p.shortcode, p.typ, p.kategorie_id, pr.id AS produkt_id,
            p.brand_id, p.titel, p.sortierung, p.aktiv, p.erstellt_am,
            k.name AS kategorie_name, k.slug AS kategorie_slug,
            b.name AS brand_name,
            pr.slug AS produkt_slug, pr.name AS produkt_name,
            pr.preis AS produkt_preis, pr.waehrung AS produkt_waehrung,
            pr.hauptbild_url AS produkt_bild_url, p.thumbnail_url${PUBLIC_FROM_SQL}
      WHERE ${conds.join(" AND ")}
      ORDER BY p.sortierung, p.erstellt_am DESC${limitSql}${offsetSql}`,
    vals,
  );
  return r.rows;
}

/** Paginierte öffentliche Abfrage inkl. Zähler für Typ-Switch & „В наличии“. */
export async function instagramPostsPublicPage(
  params: InstagramPublicFilter & { limit?: number; offset?: number } = {},
): Promise<InstagramPublicPage> {
  const limit = Math.min(100, Math.max(1, Math.floor(params.limit ?? 24)));
  const offset = Math.max(0, Math.floor(params.offset ?? 0));

  const itemsFilter = buildPublicFilterSql(params);
  // Zähler für Reels/Posts/Verfügbar berücksichtigen Kategorie + Suche, aber nicht typ/nurVerfuegbar selbst
  const baseFilter = buildPublicFilterSql({ kategorie: params.kategorie, suche: params.suche });

  const [items, countRes, facetRes] = await Promise.all([
    instagramPostsPublic({ ...params, limit, offset }),
    query<{ gesamt: number }>(
      `SELECT COUNT(*)::int AS gesamt${PUBLIC_FROM_SQL} WHERE ${itemsFilter.conds.join(" AND ")}`,
      itemsFilter.vals,
    ),
    query<{ alle: number; reel: number; p: number; story: number; verfuegbar: number }>(
      `SELECT
          COUNT(*)::int AS alle,
          COUNT(*) FILTER (WHERE p.typ = 'reel')::int AS reel,
          COUNT(*) FILTER (WHERE p.typ IN ('p', 'tv'))::int AS p,
          COUNT(*) FILTER (WHERE p.typ = 'story')::int AS story,
          COUNT(*) FILTER (WHERE pr.id IS NOT NULL)::int AS verfuegbar
       ${PUBLIC_FROM_SQL}
       WHERE ${baseFilter.conds.join(" AND ")}`,
      baseFilter.vals,
    ),
  ]);

  const gesamt = countRes.rows[0]?.gesamt ?? items.length;
  const f = facetRes.rows[0] ?? { alle: gesamt, reel: 0, p: 0, story: 0, verfuegbar: 0 };
  return {
    items,
    gesamt,
    hatMehr: offset + items.length < gesamt,
    typCounts: { alle: f.alle, reel: f.reel, p: f.p, story: f.story },
    verfuegbarAnzahl: f.verfuegbar,
  };
}

/** Aktive Stories (typ = 'story') für die obere Highlights-Leiste in /tg/instagram. */
export async function instagramStoriesPublic(kategorie?: string): Promise<InstagramPost[]> {
  return instagramPostsPublic({ kategorie, typ: "story", limit: 60 });
}

// ── Admin ───────────────────────────────────────────────────────────────────

export async function instagramKategorienAlle(): Promise<InstagramKategorie[]> {
  const r = await query<InstagramKategorie>(
    `SELECT k.id, k.name, k.slug, k.sortierung, k.aktiv, k.erstellt_am,
            (SELECT COUNT(*)::int FROM sebo.instagram_posts p WHERE p.kategorie_id = k.id) AS anzahl
       FROM sebo.instagram_kategorien k
      ORDER BY k.sortierung, k.name`,
  );
  return r.rows;
}

async function ensureCategoryRow(fullName: string): Promise<InstagramKategorie> {
  const existing = await query<InstagramKategorie>(
    `SELECT id, name, slug, sortierung, aktiv, erstellt_am
       FROM sebo.instagram_kategorien
      WHERE LOWER(name) = LOWER($1)
      LIMIT 1`,
    [fullName],
  );
  if (existing.rows[0]) return existing.rows[0];

  let slug = generateSlug(fullName);
  const slugExists = await query(`SELECT 1 FROM sebo.instagram_kategorien WHERE slug = $1`, [slug]);
  if ((slugExists.rowCount ?? 0) > 0) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  const r = await query<InstagramKategorie>(
    `INSERT INTO sebo.instagram_kategorien (name, slug)
     VALUES ($1, $2)
     RETURNING id, name, slug, sortierung, aktiv, erstellt_am`,
    [fullName, slug],
  );
  return r.rows[0];
}

export async function instagramKategorieErstellen(
  name: string,
  parentName?: string | null,
): Promise<InstagramKategorie> {
  const fullName = formatInstagramCategoryName(name, parentName);
  const parsed = parseInstagramCategoryName(fullName);
  // Falls Unterkategorie angelegt wird, sicherstellen, dass auch die Hauptkategorie existiert.
  if (parsed.parentName) {
    await ensureCategoryRow(parsed.parentName);
  }
  return ensureCategoryRow(fullName);
}

let videoColumnReadyPromise: Promise<boolean> | null = null;

/**
 * Prüft einmalig pro Prozess, ob `sebo.instagram_posts.telegram_video_file_id`
 * existiert (Migration 135). Falls sie noch fehlt und die DB-Rolle ALTER darf,
 * wird sie idempotent ergänzt; ansonsten fällt die Abfrage crashfrei auf NULL zurück.
 */
async function hasTelegramVideoColumn(): Promise<boolean> {
  if (!videoColumnReadyPromise) {
    videoColumnReadyPromise = (async () => {
      try {
        const check = await query<{ exists: number }>(
          `SELECT 1 AS exists
             FROM information_schema.columns
            WHERE table_schema = 'sebo'
              AND table_name = 'instagram_posts'
              AND column_name = 'telegram_video_file_id'
            LIMIT 1`,
        );
        if ((check.rowCount ?? 0) > 0) return true;
        await query(`ALTER TABLE sebo.instagram_posts ADD COLUMN IF NOT EXISTS telegram_video_file_id TEXT`);
        return true;
      } catch (err) {
        console.warn("[instagram-archive] telegram_video_file_id Spalte nicht verfügbar:", err);
        return false;
      }
    })();
  }
  return videoColumnReadyPromise;
}

export async function instagramPostsAlle(): Promise<InstagramPost[]> {
  const withVideo = await hasTelegramVideoColumn();
  const videoCol = withVideo ? "p.telegram_video_file_id" : "NULL::text AS telegram_video_file_id";
  const r = await query<InstagramPost>(
    `SELECT p.id, p.permalink, p.shortcode, p.typ, p.kategorie_id, p.produkt_id, p.brand_id,
            p.titel, p.sortierung, p.aktiv, p.erstellt_am, p.kanal_gepostet_am,
            k.name AS kategorie_name, k.slug AS kategorie_slug,
            b.name AS brand_name,
            pr.slug AS produkt_slug, pr.name AS produkt_name,
            pr.hauptbild_url AS produkt_bild_url, p.thumbnail_url, ${videoCol}
       FROM sebo.instagram_posts p
       LEFT JOIN sebo.instagram_kategorien k ON k.id = p.kategorie_id
       LEFT JOIN sebo.brands b ON b.id = p.brand_id
       LEFT JOIN sebo.produkte pr ON pr.id = p.produkt_id
      ORDER BY p.sortierung, p.erstellt_am DESC`,
  );
  return r.rows;
}

/** Aktive Posts die mit einem bestimmten Produkt verknüpft sind — für die Produktdetailseite. */
export async function instagramPostsFuerProdukt(produktId: string): Promise<InstagramPost[]> {
  const r = await query<InstagramPost>(
    `SELECT p.id, p.permalink, p.shortcode, p.typ, p.kategorie_id, pr.id AS produkt_id,
            p.titel, p.sortierung, p.aktiv, p.erstellt_am, p.kanal_gepostet_am,
            k.name AS kategorie_name, k.slug AS kategorie_slug,
            pr.slug AS produkt_slug, pr.name AS produkt_name,
            pr.hauptbild_url AS produkt_bild_url, p.thumbnail_url
       FROM sebo.instagram_posts p
       LEFT JOIN sebo.instagram_kategorien k ON k.id = p.kategorie_id
       LEFT JOIN sebo.produkte pr ON pr.id = p.produkt_id
         AND pr.aktiv = true AND pr.lagerbestand > 0 AND pr.verkauft = false
         AND pr.veroeffentlicht_am IS NOT NULL AND pr.b2c_mode != 'hidden'
      WHERE p.produkt_id = $1 AND p.aktiv = true
      ORDER BY p.sortierung, p.erstellt_am DESC`,
    [produktId],
  );
  return r.rows;
}

/** Einzelnen Post mit joins — für den Kanal-Broadcast & Bot-Callbacks. */
export async function instagramPostById(id: string): Promise<InstagramPost | null> {
  const withVideo = await hasTelegramVideoColumn();
  const videoCol = withVideo ? "p.telegram_video_file_id" : "NULL::text AS telegram_video_file_id";
  const r = await query<InstagramPost>(
    `SELECT p.id, p.permalink, p.shortcode, p.typ, p.kategorie_id, p.produkt_id, p.brand_id,
            p.titel, p.sortierung, p.aktiv, p.erstellt_am, p.kanal_gepostet_am,
            k.name AS kategorie_name, k.slug AS kategorie_slug,
            b.name AS brand_name,
            pr.slug AS produkt_slug, pr.name AS produkt_name,
            pr.hauptbild_url AS produkt_bild_url, p.thumbnail_url, ${videoCol}
       FROM sebo.instagram_posts p
       LEFT JOIN sebo.instagram_kategorien k ON k.id = p.kategorie_id
       LEFT JOIN sebo.brands b ON b.id = p.brand_id
       LEFT JOIN sebo.produkte pr ON pr.id = p.produkt_id
      WHERE p.id = $1`,
    [id],
  );
  return r.rows[0] ?? null;
}

/** Einzelnen Post anhand des Shortcodes laden (Duplikat-Check & Cover-/Video-Reply im Bot). */
export async function instagramPostByShortcode(shortcode: string): Promise<InstagramPost | null> {
  const withVideo = await hasTelegramVideoColumn();
  const videoCol = withVideo ? "p.telegram_video_file_id" : "NULL::text AS telegram_video_file_id";
  const r = await query<InstagramPost>(
    `SELECT p.id, p.permalink, p.shortcode, p.typ, p.kategorie_id, p.produkt_id, p.brand_id,
            p.titel, p.sortierung, p.aktiv, p.erstellt_am, p.kanal_gepostet_am,
            k.name AS kategorie_name, k.slug AS kategorie_slug,
            b.name AS brand_name,
            pr.slug AS produkt_slug, pr.name AS produkt_name,
            pr.hauptbild_url AS produkt_bild_url, p.thumbnail_url, ${videoCol}
       FROM sebo.instagram_posts p
       LEFT JOIN sebo.instagram_kategorien k ON k.id = p.kategorie_id
       LEFT JOIN sebo.brands b ON b.id = p.brand_id
       LEFT JOIN sebo.produkte pr ON pr.id = p.produkt_id
      WHERE p.shortcode = $1
      LIMIT 1`,
    [shortcode],
  );
  return r.rows[0] ?? null;
}

/** Idempotenz-Stempel nach manuellem Kanal-Broadcast. */
export async function instagramPostKanalMarkieren(id: string): Promise<void> {
  try {
    await query(`UPDATE sebo.instagram_posts SET kanal_gepostet_am = now() WHERE id = $1`, [id]);
  } catch { /* best-effort */ }
}

export async function instagramPostErstellen(input: {
  permalink:            string;
  shortcode:            string;
  typ:                  "p" | "reel" | "tv" | "story";
  kategorieId?:         number | null;
  produktId?:           string | null;
  brandId?:             string | null;
  titel?:               string | null;
  thumbnailUrl?:        string | null;
  telegramVideoFileId?: string | null;
  aktiv?:               boolean;
}): Promise<InstagramPost> {
  const withVideo = await hasTelegramVideoColumn();
  if (withVideo) {
    const r = await query<InstagramPost>(
      `INSERT INTO sebo.instagram_posts (permalink, shortcode, typ, kategorie_id, produkt_id, brand_id, titel, thumbnail_url, telegram_video_file_id, aktiv)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, permalink, shortcode, typ, kategorie_id, produkt_id, brand_id, titel, sortierung, aktiv, erstellt_am, kanal_gepostet_am, thumbnail_url, telegram_video_file_id`,
      [
        input.permalink,
        input.shortcode,
        input.typ,
        input.kategorieId ?? null,
        input.produktId ?? null,
        input.brandId ?? null,
        input.titel?.trim() || null,
        input.thumbnailUrl?.trim() || null,
        input.telegramVideoFileId?.trim() || null,
        input.aktiv ?? true,
      ],
    );
    return r.rows[0];
  }
  const r = await query<InstagramPost>(
    `INSERT INTO sebo.instagram_posts (permalink, shortcode, typ, kategorie_id, produkt_id, brand_id, titel, thumbnail_url, aktiv)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, permalink, shortcode, typ, kategorie_id, produkt_id, brand_id, titel, sortierung, aktiv, erstellt_am, kanal_gepostet_am, thumbnail_url`,
    [
      input.permalink,
      input.shortcode,
      input.typ,
      input.kategorieId ?? null,
      input.produktId ?? null,
      input.brandId ?? null,
      input.titel?.trim() || null,
      input.thumbnailUrl?.trim() || null,
      input.aktiv ?? true,
    ],
  );
  return { ...r.rows[0], telegram_video_file_id: null };
}

export async function instagramPostAktualisieren(
  id: string,
  input: {
    kategorieId?: number | null;
    produktId?: string | null;
    brandId?: string | null;
    titel?: string | null;
    aktiv?: boolean;
    sortierung?: number;
    thumbnailUrl?: string | null;
    telegramVideoFileId?: string | null;
  },
): Promise<void> {
  const withVideo = input.telegramVideoFileId !== undefined ? await hasTelegramVideoColumn() : false;
  const sets: string[] = [];
  const vals: unknown[] = [];
  let idx = 1;
  if (input.kategorieId !== undefined) { sets.push(`kategorie_id = $${idx++}`); vals.push(input.kategorieId); }
  if (input.produktId   !== undefined) { sets.push(`produkt_id = $${idx++}`);   vals.push(input.produktId); }
  if (input.brandId     !== undefined) { sets.push(`brand_id = $${idx++}`);     vals.push(input.brandId); }
  if (input.titel       !== undefined) { sets.push(`titel = $${idx++}`);        vals.push(input.titel?.trim() || null); }
  if (input.aktiv       !== undefined) { sets.push(`aktiv = $${idx++}`);        vals.push(input.aktiv); }
  if (input.sortierung  !== undefined) { sets.push(`sortierung = $${idx++}`);   vals.push(input.sortierung); }
  if (input.thumbnailUrl !== undefined){ sets.push(`thumbnail_url = $${idx++}`); vals.push(input.thumbnailUrl?.trim() || null); }
  if (input.telegramVideoFileId !== undefined && withVideo) {
    sets.push(`telegram_video_file_id = $${idx++}`);
    vals.push(input.telegramVideoFileId?.trim() || null);
  }
  if (sets.length === 0) return;
  vals.push(id);
  await query(`UPDATE sebo.instagram_posts SET ${sets.join(", ")} WHERE id = $${idx}`, vals);
}

export async function instagramPostLoeschen(id: string): Promise<void> {
  await query(`DELETE FROM sebo.instagram_posts WHERE id = $1`, [id]);
}

/** Setzt die Sortierung anhand der übergebenen Reihenfolge (Index = sortierung). */
export async function instagramPostsSortierungSetzen(orderedIds: string[]): Promise<void> {
  if (orderedIds.length === 0) return;
  await query(
    `UPDATE sebo.instagram_posts AS p
        SET sortierung = o.ord
       FROM unnest($1::uuid[]) WITH ORDINALITY AS o(id, ord)
      WHERE p.id = o.id`,
    [orderedIds],
  );
}
