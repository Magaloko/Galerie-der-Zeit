/* ──────────────────────────────────────────────────────────────────────────
 * 2-Ebenen-Kategorien für die Instagram-Лента («Декор › Подсвечники»).
 *
 * Funktioniert direkt auf der bestehenden Spalte `sebo.instagram_kategorien.name`
 * ohne DB-Migration:
 *   - Hauptkategorie:  "Декор"
 *   - Unterkategorie:  "Декор › Подсвечники"
 *
 * Beim Parsen werden auch manuell getippte Trenner (`>`, `→`, `/`) erkannt;
 * beim Speichern wird immer das kanonische `" › "` verwendet.
 * ────────────────────────────────────────────────────────────────────────── */

export const INSTAGRAM_SUBCAT_SEP = " › ";

const SPLIT_SEP_RE = /\s*(?:›|→|>|\/)\s*/;

export interface ParsedInstagramCategory {
  parentName: string | null;
  label: string;
  fullName: string;
}

export interface InstagramCategoryChild {
  id: number;
  name: string;
  label: string;
  slug: string;
  anzahl: number;
}

export interface InstagramCategoryGroup {
  id: number | null;
  name: string;
  slug: string;
  directCount: number;
  totalCount: number;
  children: InstagramCategoryChild[];
}

export function parseInstagramCategoryName(raw: string): ParsedInstagramCategory {
  const trimmed = raw.trim();
  const parts = trimmed.split(SPLIT_SEP_RE).map(p => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const parentName = parts[0];
    const label = parts.slice(1).join(" · ");
    return {
      parentName,
      label,
      fullName: `${parentName}${INSTAGRAM_SUBCAT_SEP}${label}`,
    };
  }
  return {
    parentName: null,
    label: trimmed,
    fullName: trimmed,
  };
}

export function formatInstagramCategoryName(name: string, parentName?: string | null): string {
  const cleanParent = parentName?.trim()
    ? parseInstagramCategoryName(parentName).parentName ?? parseInstagramCategoryName(parentName).label
    : null;
  const parsed = parseInstagramCategoryName(name);
  if (cleanParent) {
    // Falls Nutzer im Feld schon "Декор › Подсвечники" eingetippt hat, nicht doppeln.
    const childLabel = parsed.parentName && parsed.parentName.toLowerCase() === cleanParent.toLowerCase()
      ? parsed.label
      : parsed.label;
    return `${cleanParent}${INSTAGRAM_SUBCAT_SEP}${childLabel}`;
  }
  return parsed.fullName;
}

/**
 * Gruppiert flache Kategorien in einen 2-Ebenen-Baum (Hauptkategorien + Unterkategorien).
 * Erhält die DB-Reihenfolge und summiert `totalCount` (direkte Posts + Posts aller Kinder).
 */
export function buildInstagramCategoryTree<
  T extends { id: number; name: string; slug: string; anzahl?: number; aktiv?: boolean },
>(items: T[]): InstagramCategoryGroup[] {
  const groups: InstagramCategoryGroup[] = [];
  const byKey = new Map<string, InstagramCategoryGroup>();

  const getOrCreateGroup = (parentName: string, fallbackSlug: string): InstagramCategoryGroup => {
    const key = parentName.toLowerCase();
    const existing = byKey.get(key);
    if (existing) return existing;
    const created: InstagramCategoryGroup = {
      id: null,
      name: parentName,
      slug: fallbackSlug,
      directCount: 0,
      totalCount: 0,
      children: [],
    };
    byKey.set(key, created);
    groups.push(created);
    return created;
  };

  // 1) Erst alle Hauptkategorien registrieren, damit ihre echten IDs & Slugs Vorrang haben.
  for (const item of items) {
    const parsed = parseInstagramCategoryName(item.name);
    if (!parsed.parentName) {
      const group = getOrCreateGroup(parsed.label, item.slug);
      group.id = item.id;
      group.slug = item.slug;
      group.directCount = item.anzahl ?? 0;
      group.totalCount += item.anzahl ?? 0;
    }
  }

  // 2) Danach alle Unterkategorien an ihre jeweilige Hauptkategorie anhängen.
  for (const item of items) {
    const parsed = parseInstagramCategoryName(item.name);
    if (parsed.parentName) {
      const group = getOrCreateGroup(parsed.parentName, item.slug);
      const count = item.anzahl ?? 0;
      group.children.push({
        id: item.id,
        name: item.name,
        label: parsed.label,
        slug: item.slug,
        anzahl: count,
      });
      group.totalCount += count;
    }
  }

  return groups;
}
