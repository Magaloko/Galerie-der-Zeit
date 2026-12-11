import { query } from "./index";
import { sanitizeModuleTabs, DEFAULT_MODULE_TABS, MODULE_BY_KEY } from "@/lib/app-modules";

export type ReestrPageSize = 10 | 30 | 50 | 100;

export interface OperatorPreferences {
  view_style:          "tiles" | "list";
  module_tabs:         string[];
  hidden_modules:      string[];
  reestr_page_size?:   ReestrPageSize;
  reestr_hidden_cols?: string[];
}

export const DEFAULT_OPERATOR_PREFERENCES: OperatorPreferences = {
  view_style:          "tiles",
  module_tabs:         [...DEFAULT_MODULE_TABS],
  hidden_modules:      [],
  reestr_page_size:    30,
  reestr_hidden_cols:  [],
};

function sanitizePageSize(val: unknown): ReestrPageSize {
  const n = Number(val);
  if (n === 10 || n === 30 || n === 50 || n === 100) return n;
  return 30;
}

function sanitizeHiddenCols(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((k): k is string => typeof k === "string" && k.trim().length > 0 && k.length <= 40)
    .filter((k, i, a) => a.indexOf(k) === i)
    .slice(0, 30);
}

function sanitizeHidden(keys: unknown): string[] {
  const arr = Array.isArray(keys) ? keys : [];
  return arr.filter((k): k is string => typeof k === "string" && !!MODULE_BY_KEY[k])
            .filter((k, i, a) => a.indexOf(k) === i);
}

/**
 * Lädt die Operator-App-Prefs eines Benutzers (sebo.benutzer.operator_preferences).
 * Robust: bei jedem Fehler (z.B. Spalte fehlt vor Migration) → Defaults, damit die
 * App weiter funktioniert. Nur das Speichern braucht die Migration.
 */
export async function getOperatorPreferences(benutzerId: string): Promise<OperatorPreferences> {
  try {
    const r = await query<{ operator_preferences: Partial<OperatorPreferences> | null }>(
      `SELECT operator_preferences FROM sebo.benutzer WHERE id = $1`,
      [benutzerId],
    );
    const raw = r.rows[0]?.operator_preferences;
    if (!raw || typeof raw !== "object") return { ...DEFAULT_OPERATOR_PREFERENCES };
    return {
      view_style:          raw.view_style === "list" ? "list" : "tiles",
      module_tabs:         sanitizeModuleTabs(raw.module_tabs),
      hidden_modules:      sanitizeHidden((raw as { hidden_modules?: unknown }).hidden_modules),
      reestr_page_size:    sanitizePageSize((raw as { reestr_page_size?: unknown }).reestr_page_size),
      reestr_hidden_cols:  sanitizeHiddenCols((raw as { reestr_hidden_cols?: unknown }).reestr_hidden_cols),
    };
  } catch {
    return { ...DEFAULT_OPERATOR_PREFERENCES };
  }
}

/**
 * Speichert (teilweise) Prefs. Merged mit aktuellem Stand, validiert module_tabs.
 */
export async function setOperatorPreferences(
  benutzerId: string,
  updates: Partial<OperatorPreferences>,
): Promise<OperatorPreferences> {
  const current = await getOperatorPreferences(benutzerId);
  const next: OperatorPreferences = {
    view_style:  updates.view_style === "list" ? "list"
               : updates.view_style === "tiles" ? "tiles"
               : current.view_style,
    module_tabs: updates.module_tabs !== undefined
               ? sanitizeModuleTabs(updates.module_tabs)
               : current.module_tabs,
    hidden_modules: updates.hidden_modules !== undefined
               ? sanitizeHidden(updates.hidden_modules)
               : current.hidden_modules,
    reestr_page_size: updates.reestr_page_size !== undefined
               ? sanitizePageSize(updates.reestr_page_size)
               : (current.reestr_page_size ?? 30),
    reestr_hidden_cols: updates.reestr_hidden_cols !== undefined
               ? sanitizeHiddenCols(updates.reestr_hidden_cols)
               : (current.reestr_hidden_cols ?? []),
  };
  await query(
    `UPDATE sebo.benutzer SET operator_preferences = $1, aktualisiert_am = now() WHERE id = $2`,
    [JSON.stringify(next), benutzerId],
  );
  return next;
}
