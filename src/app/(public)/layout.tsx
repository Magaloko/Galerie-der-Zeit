import { SiteHeader }   from "@/components/layout/site-header";
import { SiteFooter }   from "@/components/layout/site-footer";
import { MobileTabBarServer } from "@/components/layout/mobile-tab-bar-server";
import { ChatWidget }   from "@/components/ai/chat-widget";
import { CookieBanner } from "@/components/cookie-banner";
import { FeatureGate }  from "@/components/feature-gate";
import { LenisProvider } from "@/components/providers/lenis-provider";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    // LenisProvider (Smooth-Scroll + GSAP) NUR im Public-Bereich — nicht im
    // Root-Layout, damit Admin/Mini-App/Kunden-Bereich nicht ~110 KB JS laden.
    <LenisProvider>
      {/* KEIN globaler heller Wrapper-Bg: die Editorial-Seiten (about/instagram/
          kategorien) nutzen helle Schrift auf dem dunklen Body. Ein Paper-Bg hier
          macht deren Text unlesbar (vgl. Revert 390d773). Helle Shop-Seiten setzen
          ihren eigenen Paper-Bg (z.B. katalog/page.tsx). */}
      <div className="flex flex-col min-h-screen">
        <SiteHeader />
        <main className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <MobileTabBarServer />
        {/* ChatWidget nur wenn KI-Assistent aktiv (Admin-Toggle) */}
        <FeatureGate feature="ki_assistent">
          <ChatWidget />
        </FeatureGate>
        <CookieBanner />
      </div>
    </LenisProvider>
  );
}
