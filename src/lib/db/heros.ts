import { query } from "./index";

export interface Hero {
  id:                 number;
  name:               string;
  aktiv:              boolean;
  position:           number;
  hintergrund_url:    string;
  hintergrund_poster: string | null;
  eyebrow:            string;
  titel_oben:         string;
  titel_unten:        string;
  untertitel:         string;
  cta1_text:          string;
  cta1_href:          string;
  cta2_text:          string | null;
  cta2_href:          string | null;
  /** Optionales Roh-HTML (sanitisiert gerendert). Gesetzt → ersetzt die Felder. */
  inhalt_html:        string | null;
  erstellt_am:        string;
  aktualisiert_am:    string;
}

export interface HeroInput {
  name:               string;
  aktiv?:             boolean;
  position?:          number;
  hintergrund_url:    string;
  hintergrund_poster?: string | null;
  eyebrow?:           string;
  titel_oben?:        string;
  titel_unten?:       string;
  untertitel?:        string;
  cta1_text?:         string;
  cta1_href?:         string;
  cta2_text?:         string | null;
  cta2_href?:         string | null;
  inhalt_html?:       string | null;
}

const COLS = `id, name, aktiv, position, hintergrund_url, hintergrund_poster,
  eyebrow, titel_oben, titel_unten, untertitel,
  cta1_text, cta1_href, cta2_text, cta2_href, inhalt_html,
  erstellt_am, aktualisiert_am`;

/** Alle aktiven Heros nach Position — für die Homepage. */
export async function aktiveHeros(): Promise<Hero[]> {
  const r = await query<Hero>(
    `SELECT ${COLS} FROM sebo.heros WHERE aktiv = true ORDER BY position ASC`,
  );
  return r.rows;
}

/** Alle Heros (aktiv + inaktiv) — für Admin-Liste. */
export async function alleHeros(): Promise<Hero[]> {
  const r = await query<Hero>(
    `SELECT ${COLS} FROM sebo.heros ORDER BY position ASC, id ASC`,
  );
  return r.rows;
}

/** Einzelnen Hero per ID — für Editor. */
export async function heroById(id: number): Promise<Hero | null> {
  const r = await query<Hero>(
    `SELECT ${COLS} FROM sebo.heros WHERE id = $1`,
    [id],
  );
  return r.rows[0] ?? null;
}

/** Neuen Hero anlegen. position = aktuelles Maximum + 1. */
export async function heroAnlegen(data: HeroInput): Promise<Hero> {
  const r = await query<Hero>(
    `INSERT INTO sebo.heros
       (name, aktiv, position, hintergrund_url, hintergrund_poster,
        eyebrow, titel_oben, titel_unten, untertitel,
        cta1_text, cta1_href, cta2_text, cta2_href, inhalt_html)
     VALUES ($1,$2,
       COALESCE((SELECT MAX(position)+1 FROM sebo.heros), 0),
       $3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING ${COLS}`,
    [
      data.name, data.aktiv ?? true,
      data.hintergrund_url, data.hintergrund_poster ?? null,
      data.eyebrow ?? '', data.titel_oben ?? '', data.titel_unten ?? '',
      data.untertitel ?? '',
      data.cta1_text ?? '', data.cta1_href ?? '/katalog',
      data.cta2_text ?? null, data.cta2_href ?? null,
      data.inhalt_html ?? null,
    ],
  );
  return r.rows[0];
}

/** Hero-Felder aktualisieren. */
export async function heroAktualisieren(id: number, data: Partial<HeroInput>): Promise<Hero> {
  const sets: string[] = [];
  const vals: unknown[] = [];
  let i = 1;
  const push = (col: string, val: unknown) => { sets.push(`${col} = $${i++}`); vals.push(val); };

  if (data.name               !== undefined) push('name',               data.name);
  if (data.aktiv              !== undefined) push('aktiv',              data.aktiv);
  if (data.hintergrund_url    !== undefined) push('hintergrund_url',    data.hintergrund_url);
  if (data.hintergrund_poster !== undefined) push('hintergrund_poster', data.hintergrund_poster);
  if (data.eyebrow            !== undefined) push('eyebrow',            data.eyebrow);
  if (data.titel_oben         !== undefined) push('titel_oben',         data.titel_oben);
  if (data.titel_unten        !== undefined) push('titel_unten',        data.titel_unten);
  if (data.untertitel         !== undefined) push('untertitel',         data.untertitel);
  if (data.cta1_text          !== undefined) push('cta1_text',          data.cta1_text);
  if (data.cta1_href          !== undefined) push('cta1_href',          data.cta1_href);
  if (data.cta2_text          !== undefined) push('cta2_text',          data.cta2_text);
  if (data.cta2_href          !== undefined) push('cta2_href',          data.cta2_href);
  if (data.inhalt_html        !== undefined) push('inhalt_html',        data.inhalt_html);

  sets.push(`aktualisiert_am = now()`);
  vals.push(id);

  const r = await query<Hero>(
    `UPDATE sebo.heros SET ${sets.join(', ')} WHERE id = $${i} RETURNING ${COLS}`,
    vals,
  );
  if (!r.rows[0]) throw new Error(`Hero ${id} nicht gefunden`);
  return r.rows[0];
}

/** Hero löschen. */
export async function heroLoeschen(id: number): Promise<void> {
  await query(`DELETE FROM sebo.heros WHERE id = $1`, [id]);
}

/**
 * Positionen neu setzen nach Drag-Reorder.
 * ids = Array von Hero-IDs in gewünschter Reihenfolge (Index = neue Position).
 */
export async function heroPositionenSetzen(ids: number[]): Promise<void> {
  await Promise.all(
    ids.map((id, position) =>
      query(`UPDATE sebo.heros SET position = $1, aktualisiert_am = now() WHERE id = $2`, [position, id]),
    ),
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Startseiten-Hero-Variante (Admin-Umschaltung Slider/Spotlight/Aus)
// Gespeichert als Key `home_hero_variant` im generischen Key-Value-Store
// sebo.affiliate_einstellungen (PK = schluessel → UPSERT).
// ───────────────────────────────────────────────────────────────────────────

/** Welcher Hero auf der Startseite gerendert wird. */
export type HeroVariant = "slider" | "spotlight" | "off";

const HERO_VARIANT_KEY = "home_hero_variant";

function istHeroVariant(v: string): v is HeroVariant {
  return v === "slider" || v === "spotlight" || v === "off";
}

/** Aktive Hero-Variante lesen. Default `"slider"` (= bisheriges Verhalten). */
export async function getHeroVariant(): Promise<HeroVariant> {
  try {
    const r = await query<{ wert: string }>(
      `SELECT wert FROM sebo.affiliate_einstellungen WHERE schluessel = $1`,
      [HERO_VARIANT_KEY],
    );
    const wert = r.rows[0]?.wert;
    return wert && istHeroVariant(wert) ? wert : "slider";
  } catch {
    return "slider";
  }
}

/** Hero-Variante setzen (UPSERT). */
export async function setHeroVariant(variant: HeroVariant): Promise<void> {
  await query(
    `INSERT INTO sebo.affiliate_einstellungen (schluessel, wert, beschreibung, aktualisiert_am)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (schluessel) DO UPDATE SET wert = EXCLUDED.wert, aktualisiert_am = now()`,
    [HERO_VARIANT_KEY, variant, "Startseiten-Hero: slider | spotlight | off"],
  );
}

// ───────────────────────────────────────────────────────────────────────────
// HeroLogoSpotlight-Konfiguration (Admin-anpassbar, JSON im Key-Value-Store)
// ───────────────────────────────────────────────────────────────────────────

/** Editierbare Inhalte des HeroLogoSpotlight. */
export interface SpotlightConfig {
  eyebrow:    string;
  cta1_text:  string;
  cta1_href:  string;
  cta2_text:  string;   // leer = kein zweiter CTA
  cta2_href:  string;
  /** Logo-Größe in % (100 = formatfüllend wie Original). */
  logo_scale: number;
}

const SPOTLIGHT_KEY = "home_hero_spotlight";

/** Original-Defaults (allererste Version). */
export const SPOTLIGHT_DEFAULT: SpotlightConfig = {
  eyebrow:    "Винтаж с историей. Изящество вне времени.",
  cta1_text:  "Открыть каталог",
  cta1_href:  "/katalog",
  cta2_text:  "",
  cta2_href:  "",
  logo_scale: 100,
};

/** Spotlight-Konfiguration lesen (Defaults bei fehlend/kaputt). */
export async function getSpotlightConfig(): Promise<SpotlightConfig> {
  try {
    const r = await query<{ wert: string }>(
      `SELECT wert FROM sebo.affiliate_einstellungen WHERE schluessel = $1`,
      [SPOTLIGHT_KEY],
    );
    if (!r.rows[0]?.wert) return { ...SPOTLIGHT_DEFAULT };
    const parsed = JSON.parse(r.rows[0].wert) as Partial<SpotlightConfig>;
    return { ...SPOTLIGHT_DEFAULT, ...parsed };
  } catch {
    return { ...SPOTLIGHT_DEFAULT };
  }
}

/** Spotlight-Konfiguration speichern (UPSERT, normalisiert). */
export async function setSpotlightConfig(cfg: Partial<SpotlightConfig>): Promise<void> {
  const merged = { ...SPOTLIGHT_DEFAULT, ...cfg };
  const clean: SpotlightConfig = {
    eyebrow:    merged.eyebrow ?? "",
    cta1_text:  merged.cta1_text ?? "",
    cta1_href:  merged.cta1_href || "/katalog",
    cta2_text:  merged.cta2_text ?? "",
    cta2_href:  merged.cta2_href ?? "",
    logo_scale: Math.min(150, Math.max(40, Math.round(Number(merged.logo_scale) || 100))),
  };
  await query(
    `INSERT INTO sebo.affiliate_einstellungen (schluessel, wert, beschreibung, aktualisiert_am)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (schluessel) DO UPDATE SET wert = EXCLUDED.wert, aktualisiert_am = now()`,
    [SPOTLIGHT_KEY, JSON.stringify(clean), "HeroLogoSpotlight-Konfiguration (JSON)"],
  );
}
