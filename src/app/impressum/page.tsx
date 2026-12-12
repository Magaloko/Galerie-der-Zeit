import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title:       "Legal Notice",
  description: "Company details and contact information for Galerie der Zeit, Vienna.",
  alternates:  { canonical: "/impressum" },
};
export const revalidate = 3600;

/** Public seller details. Stored invoice/legal settings remain unchanged.
 * Template addresses are withheld until the owner supplies actual details.
 */
export default async function ImpressumPage() {
  const sys = await systemEinstellungenLaden();
  const hasMinimalData = Boolean(sys.firma_strasse && sys.firma_ort && !/musterstra(?:ß|ss)e/i.test(sys.firma_strasse));
  const email = sys.firma_email.trim() || "bonjour@galeriederzeit.com";

  return (
    <div className="flex flex-col min-h-screen" style={{ background: "var(--color-paper)" }}>
      <SiteHeader />
      <main className="flex-1 max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-7" style={{ color: "var(--color-ink)" }}>

        <header className="pb-6" style={{ borderBottom: "1px solid var(--color-line)" }}>
          <p className="text-[11px] uppercase font-medium mb-2" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
            Legal Notice
          </p>
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize:   "clamp(2rem, 5vw, 3rem)",
              color:      "var(--color-ink)",
              lineHeight: 1,
            }}
          >
            Imprint &amp; Gallery Details
          </h1>
          <p
            className="mt-3 text-sm"
            style={{
              fontFamily: "var(--font-italic)",
              fontStyle:  "italic",
              color:      "var(--color-ink-soft)",
            }}
          >
            Official seller and contact information for Galerie der Zeit · Vienna, Austria.
          </p>
        </header>

        {!hasMinimalData && (
          <div
            className="p-4"
            style={{
              background: "rgba(232,112,58,0.08)",
              border:     "1px solid rgba(232,112,58,0.35)",
              borderLeft: "3px solid var(--color-coral)",
              color:      "var(--color-ink-soft)",
              fontSize:   13,
            }}
          >
            Full corporate registration details are currently being finalized. You may request complete seller documentation at any time prior to purchase using the contact details below.
          </div>
        )}

        <article className="space-y-7 text-sm leading-relaxed">

          <Section title="Gallery &amp; Seller">
            <p style={{ color: "var(--color-ink)" }}>
              {sys.firma_name || "Galerie der Zeit"}<br/>
              {hasMinimalData ? (
                <>
                  {sys.firma_strasse}<br/>
                  {[sys.firma_plz, sys.firma_ort].filter(Boolean).join(" ")}<br/>
                  {sys.firma_land}
                </>
              ) : (
                <>Vienna, Austria</>
              )}
            </p>
          </Section>

          <Section title="Contact Information">
            <p>
              Email:{" "}
              <a
                href={`mailto:${email}`}
                style={{ color: "var(--color-coral)", textDecoration: "underline", textUnderlineOffset: 2 }}
              >
                {email}
              </a>
              <br/>
              {sys.firma_telefon && (
                <>Phone:{" "}
                  <a
                    href={`tel:+${sys.firma_telefon.replace(/\D/g, "")}`}
                    style={{ color: "var(--color-coral)" }}
                  >
                    {sys.firma_telefon}
                  </a>
                </>
              )}
            </p>
          </Section>

          {(sys.firma_steuer_id || sys.firma_ust_id || sys.firma_handelsregister) && (
            <Section title="Registration &amp; Tax Details">
              {sys.firma_handelsregister && <p>Commercial Register / Registration No.: <b style={{ color: "var(--color-ink)" }}>{sys.firma_handelsregister}</b></p>}
              {sys.firma_steuer_id       && <p>Tax Identification No.: <b style={{ color: "var(--color-ink)" }}>{sys.firma_steuer_id}</b></p>}
              {sys.firma_ust_id          && <p>VAT ID (UID): <b style={{ color: "var(--color-ink)" }}>{sys.firma_ust_id}</b></p>}
            </Section>
          )}

          <Section title="Editorial Responsibility">
            <p>
              {sys.firma_name || "Galerie der Zeit"} is responsible for all editorial content published on this website.
              All known provenance, condition notes, and measurements are disclosed on each object&apos;s catalog page.
              Additional high-resolution photographs and condition reports are available upon request before ordering.
            </p>
          </Section>

          <Section title="Copyright">
            <p>
              All texts, photographs, and visual materials on this website are protected by copyright.
              Any reproduction or commercial use requires prior written permission from the rights holder.
              © {new Date().getFullYear()} {sys.firma_name || "Galerie der Zeit"}.
            </p>
          </Section>

          <Section title="Returns &amp; Exchanges">
            <p>
              For full details on returns, cancellations, and worldwide shipping claims, please consult our{" "}
              <a href="/widerruf" style={{ color: "var(--color-coral)", textDecoration: "underline", textUnderlineOffset: 2 }}>
                Returns &amp; Cancellation Policy
              </a>. If you have any questions prior to purchase, our concierge team is glad to assist.
            </p>
          </Section>

        </article>

        <div className="mt-10 flex flex-wrap gap-4 text-sm" style={{ color: "var(--color-coral-deep)" }}>
          <a href="/agb" className="underline">Terms &amp; Conditions</a>
          <a href="/widerruf" className="underline">Returns &amp; Cancellation</a>
          <a href="/datenschutz" className="underline">Privacy Policy</a>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2
        className="mb-2"
        style={{
          fontFamily: "var(--font-display)",
          fontSize:   20,
          color:      "var(--color-ink)",
        }}
      >
        {title}
      </h2>
      <div style={{ color: "var(--color-ink-soft)" }}>{children}</div>
    </section>
  );
}
