import Script from "next/script";
import { CookieBanner } from "@/components/cookie-banner";
import { MiniAppTabBar } from "./tg/tab-bar";
import { ErudaLoader } from "./eruda-loader";
import { TelegramChrome } from "./telegram-chrome";
import { isFeatureEnabled } from "@/lib/db/feature-flags";
import { localPreviewEnabled } from "@/lib/local-preview";
import { query } from "@/lib/db";
import { TelegramBotLinkProvider } from "./tg/auth-gate";

/* ──────────────────────────────────────────────────────────────────────────
 * Mini-App Layout — Telegram WebView
 *
 * BEWUSST OHNE SiteHeader, Footer, MobileTabBar, ChatWidget, CookieBanner —
 * Telegram bringt eigene Chrome (Back-Button oben, MainButton unten).
 *
 * Eigene Bottom-Tab-Bar (4 Tabs) als Navigation. Padding-bottom auf <main>
 * damit Inhalte nicht hinter der Bar landen.
 *
 * Theme: Telegram-WebView injiziert CSS-Variablen wie --tg-theme-bg-color
 * basierend auf User-Theme (hell/dunkel). Wir setzen unsere Tokens darauf
 * als CSS-Fallback, sodass die Mini-App auch im Browser-Fallback lesbar ist.
 *
 * Script-Tag <Script src="https://telegram.org/js/telegram-web-app.js" />
 * lädt window.Telegram.WebApp und seine Theme-Variablen automatisch.
 * ────────────────────────────────────────────────────────────────────────── */

export const metadata = {
  title: "Galerie der Zeit",
  viewport: { width: "device-width", initialScale: 1, viewportFit: "cover" },
};

const telegramThemeVars: React.CSSProperties & Record<
  "--tg-app-bg" | "--tg-app-surface" | "--tg-app-control" | "--tg-app-text" | "--tg-app-hint" | "--tg-app-border",
  string
> = {
  "--tg-app-bg": "var(--tg-theme-bg-color, var(--color-paper))",
  "--tg-app-surface": "var(--tg-theme-section-bg-color, var(--color-bone))",
  "--tg-app-control": "var(--tg-theme-secondary-bg-color, var(--tg-theme-section-bg-color, var(--color-bone)))",
  "--tg-app-text": "var(--tg-theme-text-color, var(--color-ink))",
  "--tg-app-hint": "var(--tg-theme-hint-color, var(--color-ink-mute))",
  "--tg-app-border": "var(--tg-theme-section-separator-color, var(--color-line))",
};

export default async function TelegramLayout({ children }: { children: React.ReactNode }) {
  const [kaufenAktiv, bot] = await Promise.all([
    isFeatureEnabled("kaufen_aktiv").catch(() => true),
    query<{ username: string | null }>(
      `SELECT CASE WHEN access_token IS NOT NULL THEN username END AS username FROM sebo.kanal_konten
       WHERE kanal = 'telegram' AND aktiv = true
       ORDER BY id DESC LIMIT 1`,
    ).then(result => result.rows[0]).catch(() => null),
  ]);
  const username = bot?.username?.replace(/^@/, "") ?? "";
  const botUrl = /^[a-z0-9_]{5,32}$/i.test(username) ? `https://t.me/${username}?start=menu` : null;
  return (
    <>
      <Script
        src={localPreviewEnabled() ? "/api/local-preview/telegram" : "https://telegram.org/js/telegram-web-app.js"}
        strategy="beforeInteractive"
      />
      <div
        className="min-h-[100dvh]"
        style={{
          ...telegramThemeVars,
          // Spacer = MiniAppTabBar-Höhe inkl. Safe-Area (statt fixem pb-20,
          // das auf Notch-iPhones zu knapp ist → letzte Zeile hinter der Bar).
          paddingBottom: "var(--tg-tabbar-h)",
          background: "var(--tg-app-bg)",
          color:      "var(--tg-app-text)",
          fontFamily: "var(--font-sans)",
        }}
      >
        <TelegramChrome />
        <TelegramBotLinkProvider botUrl={botUrl}>{children}</TelegramBotLinkProvider>
        <MiniAppTabBar kaufenAktiv={kaufenAktiv} />
        <ErudaLoader />
        <CookieBanner />
      </div>
    </>
  );
}
