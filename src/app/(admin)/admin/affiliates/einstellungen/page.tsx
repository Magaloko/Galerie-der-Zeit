import { getModuleBase } from "@/lib/module-base-server";
import { Settings } from "lucide-react";
import { affiliateEinstellungenLaden } from "@/lib/db/affiliate-settings";
import { EinstellungenFormular } from "./einstellungen-formular";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Партнёрские настройки" };
export const dynamic = "force-dynamic";

export default async function EinstellungenPage() {
  const base = await getModuleBase();
  const settings = await affiliateEinstellungenLaden();

  return (
    <div className="space-y-6 max-w-2xl">
      <nav className="flex items-center gap-2 text-xs font-sans text-vintage-dust">
        <BackLink href={`${base}/affiliates`}>Партнёры</BackLink>
        <span>/</span>
        <span className="text-vintage-ink">Настройки</span>
      </nav>

      <div className="flex items-center gap-2">
        <Settings className="w-5 h-5 text-vintage-gold" />
        <h1 className="font-serif text-2xl text-vintage-espresso">Партнёрские настройки</h1>
      </div>

      <EinstellungenFormular settings={settings} />
    </div>
  );
}
