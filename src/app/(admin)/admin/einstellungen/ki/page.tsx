import { getModuleBase } from "@/lib/module-base-server";
import { Sparkles } from "lucide-react";
import { getKiKeyStatus } from "@/lib/db/ki-einstellungen";
import { KiEinstellungenFormular } from "./client";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "ИИ / DeepSeek" };
export const dynamic = "force-dynamic";

export default async function KiEinstellungenPage() {
  const base = await getModuleBase();
  const status = await getKiKeyStatus();

  return (
    <div className="space-y-5 max-w-2xl">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>

      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ ИИ-инструменты
        </p>
        <h1 className="flex items-center gap-2" style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          <Sparkles className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
          ИИ · DeepSeek
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          API-ключ для ассистента и ИИ-заполнения товаров
        </p>
      </header>

      <KiEinstellungenFormular status={status} />
    </div>
  );
}
