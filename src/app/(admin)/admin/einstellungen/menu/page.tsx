import { getModuleBase } from "@/lib/module-base-server";
import { ListTree } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { getOperatorMenuConfig } from "@/lib/db/operator-menu";
import { defaultMenuConfig } from "@/lib/menu-config";
import { APP_MODULES, MENU_GROUP_ORDER } from "@/lib/app-modules";
import { MenuEditor } from "./client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Меню" };
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MenuConfigPage() {
  const base = await getModuleBase();
  const config = (await getOperatorMenuConfig()) ?? defaultMenuConfig();
  const modulesMeta = APP_MODULES.map(m => ({ key: m.key, defaultLabel: m.label }));

  return (
    <div className="space-y-5 max-w-3xl">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>
      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>✦ Система</p>
        <h1 className="flex items-center gap-2" style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          <ListTree className="w-5 h-5" style={{ color: "var(--color-coral)" }} /> Меню
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Порядок, названия и группы разделов операторской панели
        </p>
      </header>
      <MenuEditor initialConfig={config} modulesMeta={modulesMeta} groupKeys={[...MENU_GROUP_ORDER]} />
    </div>
  );
}
