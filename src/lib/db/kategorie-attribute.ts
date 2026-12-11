import { query } from "./index";

export type KategorieAttributTyp = "text" | "number" | "select" | "multiselect" | "boolean";

export interface KategorieAttributOption { value: string; label: string }

export interface KategorieAttribut {
  id:           number;
  kategorie_id: number;
  attribut_key: string;
  label:        string;
  typ:          KategorieAttributTyp;
  einheit:      string | null;
  pflicht:      boolean;
  optionen:     KategorieAttributOption[] | null;
  sortierung:   number;
  aktiv:        boolean;
}

export interface KategorieAttributInput {
  attribut_key: string;
  label:        string;
  typ:          KategorieAttributTyp;
  einheit?:     string | null;
  pflicht?:     boolean;
  optionen?:    KategorieAttributOption[] | null;
  sortierung?:  number;
  aktiv?:       boolean;
}

/** Eigene Attribute EINER Kategorie (für den Editor; inkl. inaktiv). */
export async function attributeDerKategorie(kategorieId: number): Promise<KategorieAttribut[]> {
  const r = await query<KategorieAttribut>(
    `SELECT * FROM sebo.kategorie_attribute
      WHERE kategorie_id = $1
      ORDER BY sortierung, id`,
    [kategorieId],
  );
  return r.rows;
}

/**
 * Aufgelöste Attribute für eine Kategorie = eigene + Eltern-Kette (nur aktiv).
 * Bei gleichem attribut_key gewinnt die spezifischste (untergeordnete) Kategorie.
 * Sortierung: nach `sortierung`, dann allgemeinere (Eltern) zuerst.
 */
export async function attributeFuerKategorie(kategorieId: number): Promise<KategorieAttribut[]> {
  const r = await query<KategorieAttribut & { tiefe: number }>(
    `WITH RECURSIVE chain AS (
        SELECT id, eltern_id, 0 AS tiefe FROM sebo.kategorien WHERE id = $1
        UNION ALL
        SELECT k.id, k.eltern_id, c.tiefe + 1
          FROM sebo.kategorien k JOIN chain c ON k.id = c.eltern_id
     )
     SELECT a.*, c.tiefe
       FROM sebo.kategorie_attribute a
       JOIN chain c ON c.id = a.kategorie_id
      WHERE a.aktiv = true`,
    [kategorieId],
  );
  // Dedupe per attribut_key: kleinste tiefe (= spezifischste Kategorie) gewinnt.
  const byKey = new Map<string, KategorieAttribut & { tiefe: number }>();
  for (const row of r.rows) {
    const ex = byKey.get(row.attribut_key);
    if (!ex || row.tiefe < ex.tiefe) byKey.set(row.attribut_key, row);
  }
  return [...byKey.values()]
    .sort((a, b) => b.tiefe - a.tiefe || a.sortierung - b.sortierung || a.id - b.id)
    .map(({ tiefe: _t, ...rest }) => rest);
}

/**
 * Aufgelöste Attribute für ALLE Kategorien auf einmal (eigene + Eltern-Kette,
 * nur aktiv) — als Map `{ kategorie_id: KategorieAttribut[] }`. Für das
 * Produktformular, das je nach gewählter Kategorie client-seitig die passenden
 * Felder zeigt (ein DB-Roundtrip statt N). Dieselbe Dedupe-/Sortier-Semantik
 * wie attributeFuerKategorie: spezifischste Kategorie gewinnt bei gleichem Key,
 * allgemeinere (Eltern) zuerst. Kategorien ohne Attribute fehlen in der Map.
 */
export async function attributeMapFuerKategorien(): Promise<Record<number, KategorieAttribut[]>> {
  const [kats, attrs] = await Promise.all([
    query<{ id: number; eltern_id: number | null }>(
      `SELECT id, eltern_id FROM sebo.kategorien`,
    ),
    query<KategorieAttribut>(
      `SELECT * FROM sebo.kategorie_attribute WHERE aktiv = true ORDER BY sortierung, id`,
    ),
  ]);

  const elternOf  = new Map<number, number | null>();
  for (const k of kats.rows) elternOf.set(k.id, k.eltern_id);

  const attrsByKat = new Map<number, KategorieAttribut[]>();
  for (const a of attrs.rows) {
    const arr = attrsByKat.get(a.kategorie_id) ?? [];
    arr.push(a);
    attrsByKat.set(a.kategorie_id, arr);
  }

  const out: Record<number, KategorieAttribut[]> = {};
  for (const k of kats.rows) {
    const byKey = new Map<string, KategorieAttribut & { tiefe: number }>();
    let cur: number | null = k.id;
    let tiefe = 0;
    const seen = new Set<number>();
    while (cur != null && !seen.has(cur)) {
      seen.add(cur);
      for (const a of attrsByKat.get(cur) ?? []) {
        const ex = byKey.get(a.attribut_key);
        if (!ex || tiefe < ex.tiefe) byKey.set(a.attribut_key, { ...a, tiefe });
      }
      cur = elternOf.get(cur) ?? null;
      tiefe++;
    }
    const list = [...byKey.values()]
      .sort((a, b) => b.tiefe - a.tiefe || a.sortierung - b.sortierung || a.id - b.id)
      .map(({ tiefe: _t, ...rest }) => rest);
    if (list.length > 0) out[k.id] = list;
  }
  return out;
}

/**
 * Prüft kategorie-abhängige Pflichtattribute gegen die übergebenen Werte
 * (meta.attribute). Gibt die fehlenden zurück (key + Label). Leere Strings /
 * leere Arrays / null gelten als nicht ausgefüllt; boolean (true|false) gilt
 * als ausgefüllt. Ohne Kategorie → nichts zu prüfen.
 */
export async function fehlendePflichtAttribute(
  kategorieId: number | null | undefined,
  werte: Record<string, unknown> | null | undefined,
): Promise<{ key: string; label: string }[]> {
  if (!kategorieId) return [];
  const defs = await attributeFuerKategorie(kategorieId);
  const fehlt = (v: unknown): boolean => {
    if (v === undefined || v === null) return true;
    if (typeof v === "string") return v.trim() === "";
    if (Array.isArray(v)) return v.length === 0;
    return false; // number / boolean gelten als gesetzt
  };
  return defs
    .filter(d => d.pflicht && fehlt(werte?.[d.attribut_key]))
    .map(d => ({ key: d.attribut_key, label: d.label }));
}

export async function attributErstellen(
  kategorieId: number, input: KategorieAttributInput,
): Promise<KategorieAttribut> {
  const r = await query<KategorieAttribut>(
    `INSERT INTO sebo.kategorie_attribute
       (kategorie_id, attribut_key, label, typ, einheit, pflicht, optionen, sortierung, aktiv)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [
      kategorieId,
      input.attribut_key,
      input.label,
      input.typ,
      input.einheit ?? null,
      input.pflicht ?? false,
      input.optionen ? JSON.stringify(input.optionen) : null,
      input.sortierung ?? 0,
      input.aktiv ?? true,
    ],
  );
  return r.rows[0];
}

export async function attributAktualisieren(
  id: number, input: Partial<KategorieAttributInput>,
): Promise<void> {
  const felder: string[] = [];
  const werte: unknown[] = [];
  let i = 1;
  const map: Array<[keyof KategorieAttributInput, string, boolean?]> = [
    ["attribut_key", "attribut_key"],
    ["label", "label"],
    ["typ", "typ"],
    ["einheit", "einheit"],
    ["pflicht", "pflicht"],
    ["optionen", "optionen", true],
    ["sortierung", "sortierung"],
    ["aktiv", "aktiv"],
  ];
  for (const [key, col, isJson] of map) {
    if (key in input && input[key] !== undefined) {
      felder.push(`${col} = $${i++}`);
      const v = input[key];
      werte.push(isJson ? (v ? JSON.stringify(v) : null) : (v ?? null));
    }
  }
  if (felder.length === 0) return;
  werte.push(id);
  await query(`UPDATE sebo.kategorie_attribute SET ${felder.join(", ")} WHERE id = $${i}`, werte);
}

export async function attributLoeschen(id: number): Promise<void> {
  await query(`DELETE FROM sebo.kategorie_attribute WHERE id = $1`, [id]);
}
