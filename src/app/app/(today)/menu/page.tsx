import { auth } from "@/lib/auth/config";
import { adminBadgeCounts } from "@/lib/db/dashboard-v2";
import { getOperatorPreferences } from "@/lib/db/operator-preferences";
import { aktiveModulKeys, PROTECTED_MODULE_KEYS } from "@/lib/db/operator-modules";
import { getOperatorMenuConfig } from "@/lib/db/operator-menu";
import {
  partitionOperatorMenu,
  resolveLabel,
  resolveOperatorMenu,
} from "@/lib/menu-config";
import { MenuClient } from "./menu-client";

export const dynamic = "force-dynamic";

export default async function AppMenuPage() {
  const session = await auth();
  const [badges, prefs, activeKeys, menuConfig] = await Promise.all([
    adminBadgeCounts().catch(() => null),
    session?.user?.id ? getOperatorPreferences(session.user.id) : Promise.resolve(null),
    aktiveModulKeys(),
    getOperatorMenuConfig().catch(() => null),
  ]);
  const hidden = prefs?.hidden_modules ?? [];
  const groups = resolveOperatorMenu(activeKeys, menuConfig, hidden);
  const { coreGroups, advancedGroups } = partitionOperatorMenu(groups);
  const moduleLabels = Object.fromEntries(activeKeys.map((key) => [key, resolveLabel(key, menuConfig)]));

  return (
    <MenuClient
      badges={badges}
      initialView={prefs?.view_style ?? "tiles"}
      initialTabs={prefs?.module_tabs ?? ["bestellungen", "kunden", "leads"]}
      activeKeys={activeKeys}
      coreGroups={coreGroups}
      advancedGroups={advancedGroups}
      hidden={hidden}
      moduleLabels={moduleLabels}
      protectedKeys={[...PROTECTED_MODULE_KEYS]}
    />
  );
}
