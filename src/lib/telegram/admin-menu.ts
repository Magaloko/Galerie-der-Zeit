import { MODULE_BY_KEY } from "@/lib/app-modules";
import { resolveOperatorMenu, type OperatorMenuConfig } from "@/lib/menu-config";
import type { AdminBadgeCounts } from "@/lib/db/dashboard-v2";

export type TelegramAdminMenuKind = "native" | "unavailable";

interface TelegramAdminMenuItemBase {
  key: string;
  label: string;
  badgeKey?: keyof AdminBadgeCounts;
}

export type TelegramAdminMenuItem = TelegramAdminMenuItemBase & (
  | { href: string; kind: "native" }
  | { href: null; kind: "unavailable" }
);

export interface TelegramAdminMenuGroup {
  key: string;
  label: string;
  module: TelegramAdminMenuItem[];
}

const TELEGRAM_NATIVE_HREF: Record<string, string> = {
  bestellungen: "/tg/admin/orders",
  statistiken: "/tg/admin/statistik",
  produkte: "/tg/admin/produkte",
  kategorien: "/tg/admin/kategorien",
  coupons: "/tg/admin/coupons",
  kunden: "/tg/admin/kunden",
  leads: "/tg/admin/inbox",
  "crm-pipeline": "/tg/admin/pipeline",
  "crm-tasks": "/tg/admin/tasks",
  auszahlungen: "/tg/admin/auszahlungen",
  einstellungen: "/tg/admin/profil",
};

export function resolveTelegramAdminMenu(
  activeKeys: string[],
  config: OperatorMenuConfig | null,
  hiddenKeys: string[] = [],
): TelegramAdminMenuGroup[] {
  return resolveOperatorMenu(activeKeys, config, [...hiddenKeys, "b2b"])
    .map((group) => ({
      key: group.key,
      label: group.label,
      module: group.module
        .map(({ key, label }) => {
          const appModule = MODULE_BY_KEY[key];
          if (!appModule) return null;
          const nativeHref = TELEGRAM_NATIVE_HREF[key];
          const common: TelegramAdminMenuItemBase = {
            key,
            label,
            badgeKey: appModule.badgeKey,
          };
          return nativeHref
            ? { ...common, href: nativeHref, kind: "native" as const }
            : { ...common, href: null, kind: "unavailable" as const };
        })
        .filter((item): item is TelegramAdminMenuItem => item != null),
    }))
    .filter((group) => group.module.length > 0);
}
