import { auth } from "@/lib/auth/config";
import { AppShell } from "../app-shell";
import { getOperatorPreferences } from "@/lib/db/operator-preferences";
import { aktiveModulKeys } from "@/lib/db/operator-modules";
import { getOperatorMenuConfig } from "@/lib/db/operator-menu";
import { resolveLabel } from "@/lib/menu-config";
import { sanitizeModuleTabs } from "@/lib/app-modules";
import { adminBadgeCounts } from "@/lib/db/dashboard-v2";

export default async function ModulesLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const [prefs, badges, activeKeys, menuConfig] = await Promise.all([
    session?.user?.id ? getOperatorPreferences(session.user.id) : Promise.resolve(null),
    adminBadgeCounts().catch(() => null),
    aktiveModulKeys(),
    getOperatorMenuConfig().catch(() => null),
  ]);
  const middleTabs = sanitizeModuleTabs(prefs?.module_tabs ?? null, activeKeys);
  const tabLabels = Object.fromEntries(middleTabs.map(k => [k, resolveLabel(k, menuConfig)]));
  return (
    <AppShell userName={session?.user?.name} middleTabs={middleTabs} badges={badges} tabLabels={tabLabels} fluid>
      {children}
    </AppShell>
  );
}
