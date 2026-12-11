import { query } from "./index";
import type { OperatorMenuConfig } from "@/lib/menu-config";

const MENU_CONFIG_KEY = "operator_menu_config";

/** Globale Menü-Config lesen. null = keine gesetzt (Aufrufer nutzt defaultMenuConfig). */
export async function getOperatorMenuConfig(): Promise<OperatorMenuConfig | null> {
  try {
    const r = await query<{ wert: string }>(
      `SELECT wert FROM sebo.affiliate_einstellungen WHERE schluessel = $1`,
      [MENU_CONFIG_KEY],
    );
    if (!r.rows[0]?.wert) return null;
    const parsed = JSON.parse(r.rows[0].wert) as Partial<OperatorMenuConfig>;
    if (!parsed || !Array.isArray(parsed.groups)) return null;
    return { groups: parsed.groups, moduleLabels: parsed.moduleLabels ?? {} };
  } catch {
    return null;
  }
}

/** Globale Menü-Config speichern (UPSERT). */
export async function setOperatorMenuConfig(cfg: OperatorMenuConfig): Promise<void> {
  const clean: OperatorMenuConfig = {
    groups: (cfg.groups ?? []).map(g => ({
      key:     String(g.key),
      label:   String(g.label ?? ""),
      modules: Array.isArray(g.modules) ? g.modules.map(String) : [],
    })),
    moduleLabels: cfg.moduleLabels && typeof cfg.moduleLabels === "object" ? cfg.moduleLabels : {},
  };
  await query(
    `INSERT INTO sebo.affiliate_einstellungen (schluessel, wert, beschreibung, aktualisiert_am)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (schluessel) DO UPDATE SET wert = EXCLUDED.wert, aktualisiert_am = now()`,
    [MENU_CONFIG_KEY, JSON.stringify(clean), "Operator-Menü-Konfiguration (JSON)"],
  );
}
