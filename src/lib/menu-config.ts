import {
  APP_MODULES,
  CORE_OPERATOR_MODULE_KEYS,
  MODULE_BY_KEY,
  MENU_GROUP_ORDER,
} from "@/lib/app-modules";

export interface MenuGroupConfig { key: string; label: string; modules: string[] }
export interface OperatorMenuConfig { groups: MenuGroupConfig[]; moduleLabels: Record<string, string> }

export interface ResolvedGroup {
  key: string;
  label: string;
  module: { key: string; label: string }[];
}

/** Default-Config aus der Registry (Gruppen in MENU_GROUP_ORDER, Module in APP_MODULES-Order). */
export function defaultMenuConfig(): OperatorMenuConfig {
  return {
    groups: MENU_GROUP_ORDER.map(g => ({
      key:     g,
      label:   g,
      modules: APP_MODULES.filter(m => m.group === g).map(m => m.key),
    })),
    moduleLabels: {},
  };
}

/** Modul-Label: globale Umbenennung > Registry-Default. */
export function resolveLabel(key: string, config: OperatorMenuConfig | null): string {
  const custom = config?.moduleLabels?.[key];
  if (custom && custom.trim()) return custom.trim();
  return MODULE_BY_KEY[key]?.label ?? key;
}

/**
 * Fertige, sortierte Gruppen fürs Menü: nur aktive (Разделы) Keys, ohne hiddenKeys,
 * Reihenfolge/Gruppen/Labels aus config (sonst Default). Robust: unbekannte Keys raus;
 * aktive Module ohne Config-Platz → an Default-Gruppe angehängt.
 */
export function resolveOperatorMenu(
  activeKeys: string[],
  config: OperatorMenuConfig | null,
  hiddenKeys: string[] = [],
): ResolvedGroup[] {
  const active = new Set(activeKeys);
  const hidden = new Set(hiddenKeys);
  const validGroup = new Set<string>(MENU_GROUP_ORDER);
  const cfg = config ?? defaultMenuConfig();
  const placed = new Set<string>();
  const groups: ResolvedGroup[] = [];

  const usable = (k: string) => MODULE_BY_KEY[k] && active.has(k) && !hidden.has(k) && !placed.has(k);

  for (const g of cfg.groups) {
    if (!validGroup.has(g.key)) continue; // unbekannte Gruppe → Module fallen in den Merge unten
    const mods = g.modules
      .filter(usable)
      .map(k => { placed.add(k); return { key: k, label: resolveLabel(k, config) }; });
    groups.push({ key: g.key, label: g.label?.trim() || g.key, module: mods });
  }

  // Merge: aktive Module ohne Platz → an ihre Default-Gruppe (in Registry-Reihenfolge).
  for (const m of APP_MODULES) {
    if (!usable(m.key)) continue;
    let grp = groups.find(x => x.key === m.group);
    if (!grp) { grp = { key: m.group, label: m.group, module: [] }; groups.push(grp); }
    grp.module.push({ key: m.key, label: resolveLabel(m.key, config) });
    placed.add(m.key);
  }

  return groups.filter(g => g.module.length > 0);
}

export function partitionOperatorMenu(groups: ResolvedGroup[]): {
  coreGroups: ResolvedGroup[];
  advancedGroups: ResolvedGroup[];
} {
  const select = (core: boolean): ResolvedGroup[] => groups
    .map(group => ({
      ...group,
      module: group.module.filter(item => CORE_OPERATOR_MODULE_KEYS.has(item.key) === core),
    }))
    .filter(group => group.module.length > 0);

  return { coreGroups: select(true), advancedGroups: select(false) };
}
