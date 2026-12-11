import { getModuleBase } from "@/lib/module-base-server";
import { LayoutGrid, Info } from "lucide-react";
import { getModulStatus, PROTECTED_MODULE_KEYS } from "@/lib/db/operator-modules";
import { APP_MODULES, MENU_GROUP_ORDER } from "@/lib/app-modules";
import { BereicheFormular } from "./client";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Разделы" };
export const dynamic    = "force-dynamic";
export const revalidate = 0;

/**
 * Admin > Einstellungen > Разделы
 *
 * Globale An/Aus-Schalter für die Operator-Module. Wirkt sofort: deaktiviertes
 * Modul verschwindet aus Menü/Tab-Bar und seine Route gibt 404. Kern-Module
 * (Настройки/Товары/Заказы) sind geschützt (immer an).
 */
export default async function BereichePage() {
  const base   = await getModuleBase();
  const status = await getModulStatus();

  // Serialisierbare Liste (Icons bleiben in der Registry, nicht über Server-Grenze).
  const moduleItems = APP_MODULES.map(m => ({
    key:           m.key,
    label:         m.label,
    group:         m.group,
    enabled:       status[m.key] !== false,
    protectedKern: PROTECTED_MODULE_KEYS.has(m.key),
  }));

  return (
    <div className="space-y-5 max-w-3xl">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>

      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Система
        </p>
        <h1 className="flex items-center gap-2" style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          <LayoutGrid className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
          Разделы
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Включить/выключить разделы операторской панели
        </p>
      </header>

      <div className="settings-note p-4 flex items-start gap-3">
        <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--color-coral)" }} />
        <div className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>
          <p>
            Выключенный раздел исчезает из меню и нижней панели, а его страница
            возвращает <strong>404</strong>. Изменения вступают в силу сразу (кэш 5 секунд).
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--color-ink-mute)" }}>
            «Настройки», «Товары» и «Заказы» защищены и всегда включены.
          </p>
        </div>
      </div>

      <BereicheFormular module={moduleItems} groupOrder={MENU_GROUP_ORDER} />
    </div>
  );
}
