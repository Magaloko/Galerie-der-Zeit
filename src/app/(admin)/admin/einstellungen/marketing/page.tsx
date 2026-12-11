import { getModuleBase } from "@/lib/module-base-server";
import { getAllMarketingStrings } from "@/lib/db/marketing-strings";
import { MarketingTextsClient } from "./client";
import { BackLink } from "@/components/ui/back-link";
import { MessageSquareText } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Маркетинговые тексты" };
export const dynamic = "force-dynamic";

/* ──────────────────────────────────────────────────────────────────────────
 * Admin → Einstellungen → Marketing-Texte
 *
 * Listet alle editierbaren Marketing-Strings auf (Hero, Ticker, Promo,
 * Newsletter). Jeder Eintrag hat 3 Sprach-Felder (RU/EN/DE).
 *
 * Die Server-Component lädt initial alle Strings, der Client kümmert sich
 * um Edit-Form + Save-Action. Cache wird beim Save invalidiert.
 * ────────────────────────────────────────────────────────────────────────── */
export default async function MarketingTextsPage() {
  const base = await getModuleBase();
  const strings = await getAllMarketingStrings();

  return (
    <div className="max-w-4xl space-y-6">

      <nav
        className="text-[11px] uppercase font-medium flex items-center gap-2"
        style={{ letterSpacing: "0.18em", color: "var(--color-ink-mute)" }}
      >
        <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>
        <span>/</span>
        <span style={{ color: "var(--color-ink)" }}>Маркетинговые тексты</span>
      </nav>

      <header>
        <p
          className="text-[11px] uppercase font-medium mb-2"
          style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
        >
          Управление контентом
        </p>
        <h1
          className="flex items-center gap-3"
          style={{
            fontFamily: "var(--font-display)",
            fontSize:   28,
            color:      "var(--color-ink)",
          }}
        >
          <MessageSquareText className="w-6 h-6" style={{ color: "var(--color-coral)" }} />
          Маркетинговые тексты
        </h1>
        <p
          className="mt-2 text-sm max-w-2xl"
          style={{
            fontFamily: "var(--font-italic)",
            fontStyle:  "italic",
            color:      "var(--color-ink-soft)",
          }}
        >
          Hero-заголовки, тикер, промо-бар и тексты рассылки — редактируются по языкам.
          Изменения появляются на сайте примерно через 60 секунд (TTL серверного кеша).
        </p>
      </header>

      <MarketingTextsClient strings={strings} />
    </div>
  );
}
