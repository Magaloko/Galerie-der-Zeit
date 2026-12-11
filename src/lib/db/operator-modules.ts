import { query } from "./index";
import { notFound } from "next/navigation";
import { APP_MODULES } from "@/lib/app-modules";

/* ──────────────────────────────────────────────────────────────────────────
 * Operator-Modul-Schalter — global, zur Laufzeit (spiegelt feature-flags.ts).
 *
 * Semantik: opt-out. Fehlende DB-Zeile = Modul aktiv. 5 s In-Memory-Cache.
 * Geschützter Kern (PROTECTED_MODULE_KEYS) ist IMMER aktiv — dreifach gesichert
 * (Status-Erzwingung, Setter-Ablehnung, Guard-Bypass).
 * ────────────────────────────────────────────────────────────────────────── */

/** Module, die nie deaktiviert werden dürfen (Aussperr-/Kern-Schutz). */
export const PROTECTED_MODULE_KEYS = new Set<string>([
  "einstellungen", "produkte", "bestellungen",
]);

const ALL_MODULE_KEYS = APP_MODULES.map(m => m.key);

const CACHE_TTL_MS = 5_000;
let cache: { data: Record<string, boolean>; loaded: number } | null = null;
function clearCache(): void { cache = null; }

/** Default: alle Module aktiv. */
function defaults(): Record<string, boolean> {
  return Object.fromEntries(ALL_MODULE_KEYS.map(k => [k, true]));
}

async function loadAll(): Promise<Record<string, boolean>> {
  const r = await query<{ schluessel: string; aktiviert: boolean }>(
    `SELECT schluessel, aktiviert FROM sebo.operator_module_flags`,
  );
  const map = defaults();
  for (const row of r.rows) {
    if (row.schluessel in map) map[row.schluessel] = row.aktiviert;
  }
  // Geschützte Module IMMER aktiv — egal was in der DB steht.
  for (const k of PROTECTED_MODULE_KEYS) if (k in map) map[k] = true;
  return map;
}

/** Alle Modul-Status (gecached 5 s). Fail-OPEN: DB-Fehler ⇒ alle an. */
export async function getModulStatus(): Promise<Record<string, boolean>> {
  const jetzt = Date.now();
  if (cache && jetzt - cache.loaded < CACHE_TTL_MS) return cache.data;
  try {
    const data = await loadAll();
    cache = { data, loaded: jetzt };
    return data;
  } catch (err) {
    console.warn("[operator-modules] DB-Lookup fehlgeschlagen, fail-open:", err);
    return defaults();
  }
}

/** Einzelnes Modul aktiv? Geschützte immer true. */
export async function istModulAktiv(key: string): Promise<boolean> {
  if (PROTECTED_MODULE_KEYS.has(key)) return true;
  const all = await getModulStatus();
  return all[key] ?? true;
}

/** Liste der aktiven Modul-Keys (Registry-Reihenfolge). */
export async function aktiveModulKeys(): Promise<string[]> {
  const all = await getModulStatus();
  return ALL_MODULE_KEYS.filter(k => all[k] !== false);
}

/** Ein Modul setzen (Admin-Action). Lehnt geschützte Keys ab. Audit + Cache-Clear. */
export async function setModul(
  key: string, aktiviert: boolean, adminEmail?: string,
): Promise<void> {
  if (PROTECTED_MODULE_KEYS.has(key)) {
    console.warn(`[operator-modules] '${key}' ist geschützt — Änderung ignoriert.`);
    return;
  }
  if (!ALL_MODULE_KEYS.includes(key)) return; // unbekannter Key

  let altWert: boolean | null = null;
  try {
    const vorher = await query<{ aktiviert: boolean }>(
      `SELECT aktiviert FROM sebo.operator_module_flags WHERE schluessel = $1`, [key],
    );
    altWert = vorher.rows[0]?.aktiviert ?? null;
  } catch {/* Audit-Lesefehler ignorieren */}

  await query(
    `INSERT INTO sebo.operator_module_flags (schluessel, aktiviert, aktualisiert_von)
     VALUES ($1, $2, $3)
     ON CONFLICT (schluessel) DO UPDATE
       SET aktiviert = EXCLUDED.aktiviert,
           aktualisiert_von = EXCLUDED.aktualisiert_von,
           aktualisiert_am = now()`,
    [key, aktiviert, adminEmail ?? null],
  );
  clearCache();

  if (altWert !== aktiviert) {
    const { auditLog } = await import("./audit-log");
    await auditLog({
      action: "operator_module_changed",
      actorEmail: adminEmail ?? null,
      entity: key,
      altWert: { aktiviert: altWert },
      neuWert: { aktiviert },
    });
  }
}

/** Bulk-Save aus dem Admin-Form (überspringt geschützte/unbekannte Keys). */
export async function setModuleBulk(
  updates: Record<string, boolean>, adminEmail?: string,
): Promise<void> {
  for (const [k, v] of Object.entries(updates)) {
    if (typeof v === "boolean" && !PROTECTED_MODULE_KEYS.has(k) && ALL_MODULE_KEYS.includes(k)) {
      await setModul(k, v, adminEmail);
    }
  }
}

/** In Modul-Quellseiten am Anfang aufrufen: deaktiviertes Modul ⇒ notFound(). */
export async function requireModul(key: string): Promise<void> {
  if (PROTECTED_MODULE_KEYS.has(key)) return;
  if (!(await istModulAktiv(key))) notFound();
}

/** Cache manuell leeren (für Tests). */
export function __clearOperatorModulesCache(): void { clearCache(); }
