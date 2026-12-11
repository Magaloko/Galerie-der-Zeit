import {
  ShoppingBag, FileText, BarChart3, TrendingUp, Package, Tag, Ticket,
  Warehouse, RadioTower, SplitSquareHorizontal, Users, Briefcase, Inbox, Mail, GitBranch, Layers, Workflow, CheckSquare,
  BookOpen, Send, Settings, Image, LayoutTemplate,
  Gift,
} from "lucide-react";
import type { AdminBadgeCounts } from "@/lib/db/dashboard-v2";

/* ──────────────────────────────────────────────────────────────────────────
 * Zentrale Modul-Registry der Operator-App (/app).
 * Single source of truth für: Menü-Seite, untere Tab-Bar und Tab-Bar-Editor.
 * Reihenfolge in MENU_GROUP_ORDER = 3 ausbalancierte Gruppen (ohne Lücken im 3er-Grid).
 * `shortLabel`: kompakte Beschriftung für die untere Tab-Bar (kein Abschneiden mit „…").
 * ────────────────────────────────────────────────────────────────────────── */

export interface AppModule {
  key:        string;          // stable key (stored in DB)
  href:       string;          // /app/…
  label:      string;          // EN label
  shortLabel?: string;         // Compact label for bottom tab bar
  icon:       React.ElementType;
  group:      string;          // Menu group (EN)
  badgeKey?:  keyof AdminBadgeCounts;
}

export const APP_MODULES: AppModule[] = [
  // Shop (6 Core = 2 full 3-col rows + 7 extended)
  { key: "produkte",      href: "/app/produkte",               label: "Products",          icon: Package,     group: "Shop" },
  { key: "inventory",     href: "/app/produkte/inventory",     label: "Inventory & Finance", shortLabel: "Inventory", icon: Warehouse, group: "Shop" },
  { key: "kategorien",    href: "/app/kategorien",             label: "Categories",        icon: Tag,         group: "Shop" },
  { key: "bestellungen",  href: "/app/bestellungen",           label: "Orders",            icon: ShoppingBag, group: "Shop", badgeKey: "orders_pending" },
  { key: "statistiken",   href: "/app/statistiken",            label: "Analytics",         icon: BarChart3,   group: "Shop" },
  { key: "coupons",       href: "/app/coupons",                label: "Coupons",           icon: Ticket,      group: "Shop" },
  { key: "draft-orders",  href: "/app/bestellungen/entwuerfe", label: "Draft Orders",      shortLabel: "Drafts",    icon: FileText, group: "Shop" },
  { key: "rechnungen",    href: "/app/rechnungen",             label: "Invoices",          icon: FileText,    group: "Shop" },
  { key: "preisanalyse",  href: "/app/preisanalyse",           label: "Price Analysis",    shortLabel: "Pricing",   icon: TrendingUp, group: "Shop" },
  { key: "product-model", href: "/app/produkte/modell",        label: "Product Variants",  shortLabel: "Variants",  icon: SplitSquareHorizontal, group: "Shop" },
  { key: "brands",        href: "/app/brands",                 label: "Brands",            icon: Briefcase,   group: "Shop" },
  { key: "heros",         href: "/app/heros",                  label: "Hero Banners",      shortLabel: "Banners",   icon: Image,     group: "Shop" },
  { key: "commerce",      href: "/app/commerce",               label: "Sales Channels",    shortLabel: "Channels",  icon: RadioTower, group: "Shop" },
  // Clients & CRM (3 Core = 1 full 3-col row + 5 extended)
  { key: "kunden",        href: "/app/kunden",                 label: "Customers",         icon: Users,       group: "Clients & CRM" },
  { key: "leads",         href: "/app/leads",                  label: "Leads",             icon: Inbox,       group: "Clients & CRM", badgeKey: "leads_unread" },
  { key: "kontakt",       href: "/app/kontakt",                label: "Messages",          icon: Mail,        group: "Clients & CRM", badgeKey: "kontakt_neu" },
  { key: "crm-pipeline",  href: "/app/crm/pipeline",           label: "Pipeline",          icon: GitBranch,   group: "Clients & CRM" },
  { key: "crm-segments",  href: "/app/crm/segments",           label: "Segments",          icon: Layers,      group: "Clients & CRM" },
  { key: "crm-flows",     href: "/app/crm/flows",              label: "Flows",             icon: Workflow,    group: "Clients & CRM" },
  { key: "crm-tasks",     href: "/app/crm/tasks",              label: "Tasks",             icon: CheckSquare, group: "Clients & CRM", badgeKey: "crm_tasks_today" },
  { key: "loyalty",       href: "/app/loyalty",                label: "Loyalty",           icon: Gift,        group: "Clients & CRM" },
  // Content & Settings (3 Core = 1 full 3-col row + 1 extended)
  { key: "journal",       href: "/app/journal",                label: "Journal",           icon: BookOpen,    group: "Content & Settings" },
  { key: "newsletter",    href: "/app/newsletter",             label: "Newsletter",        icon: Send,        group: "Content & Settings" },
  { key: "einstellungen", href: "/app/einstellungen",          label: "Settings",          icon: Settings,    group: "Content & Settings" },
  { key: "landing",       href: "/app/landing",                label: "Pages",             icon: LayoutTemplate, group: "Content & Settings" },
];

export const CORE_OPERATOR_MODULE_KEYS: ReadonlySet<string> = new Set([
  "produkte",
  "inventory",
  "kategorien",
  "bestellungen",
  "statistiken",
  "coupons",
  "kunden",
  "leads",
  "kontakt",
  "journal",
  "newsletter",
  "einstellungen",
]);

export const MODULE_BY_KEY: Record<string, AppModule> =
  Object.fromEntries(APP_MODULES.map(m => [m.key, m]));

/** Valid tab bar keys (all modules are reachable as /app routes). */
export const VALID_TAB_KEYS = new Set(APP_MODULES.map(m => m.key));

/** Default assignment for the 3 middle tab bar slots. */
export const DEFAULT_MODULE_TABS = ["bestellungen", "kunden", "leads"];

/** Menu groups in display order (3 balanced groups without gaps). */
export const MENU_GROUP_ORDER = [
  "Shop", "Clients & CRM", "Content & Settings",
];

/**
 * Sanitisiert eine Tab-Auswahl: nur bekannte (und optional erlaubte) Keys,
 * dedupe, exakt ≤3. `allowed` (z.B. aktive Module) filtert zusätzlich; bei
 * leerem Ergebnis fällt es auf die Default-Tabs zurück — diese werden, wenn
 * `allowed` gesetzt ist, ebenfalls nach `allowed` gefiltert.
 */
export function sanitizeModuleTabs(keys: unknown, allowed?: Iterable<string>): string[] {
  const allowSet = allowed ? new Set(allowed) : null;
  const ok = (k: string) => VALID_TAB_KEYS.has(k) && (!allowSet || allowSet.has(k));

  const arr = Array.isArray(keys) ? keys : [];
  const clean = arr
    .filter((k): k is string => typeof k === "string" && ok(k))
    .filter((k, i, a) => a.indexOf(k) === i)
    .slice(0, 3);
  if (clean.length > 0) return clean;

  // Fallback: ohne allowed exakt das alte Verhalten (unveränderte Defaults).
  return allowSet ? DEFAULT_MODULE_TABS.filter(ok) : [...DEFAULT_MODULE_TABS];
}
