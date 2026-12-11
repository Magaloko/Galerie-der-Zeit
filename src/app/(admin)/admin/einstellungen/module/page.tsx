import { getModuleBase } from "@/lib/module-base-server";
import { ToggleLeft, Info } from "lucide-react";
import { getAllFeatures, FEATURE_FLAGS, ALL_FEATURE_KEYS } from "@/lib/db/feature-flags";
import { ModuleFormular } from "./client";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Модули" };
export const dynamic    = "force-dynamic";
export const revalidate = 0;

/**
 * Admin > Einstellungen > Module
 *
 * Toggles für ein-/ausschaltbare Features (B2B, KI-Assistent, Wunschliste,
 * Kontaktformular, Auto-Translation). Module-Status wirkt sich sofort auf
 * die ganze Site aus — Route 404, UI-Element verschwindet.
 */
export default async function ModulePage() {
  const base = await getModuleBase();
  const flags = await getAllFeatures();

  return (
    <div className="space-y-5 max-w-3xl">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>

      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Система
        </p>
        <h1 className="flex items-center gap-2" style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          <ToggleLeft className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
          Модули
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Включить/выключить отдельные модули без перезапуска
        </p>
      </header>

      {/* Info-Banner */}
      <div
        className="settings-note p-4 flex items-start gap-3"
      >
        <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--color-coral)" }} />
        <div className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>
          <p>
            Изменения вступают в силу <strong>сразу</strong> после сохранения. Кешируется на 5 секунд,
            затем все страницы перечитают флаги.
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--color-ink-mute)" }}>
            Выключенный модуль: страницы возвращают 404, UI-элементы исчезают, API-эндпоинты возвращают 503.
          </p>
        </div>
      </div>

      <ModuleFormular initialFlags={flags} keys={ALL_FEATURE_KEYS} catalog={FEATURE_FLAGS} />
    </div>
  );
}
