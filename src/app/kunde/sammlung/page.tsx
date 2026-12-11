import { auth } from "@/lib/auth/config";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ownedItemsFuerCustomer } from "@/lib/db/owned-items";
import { SammlungKarte } from "@/components/kunde/sammlung-karte";
import { ArrowRight } from "lucide-react";
import { getDictionary } from "@/i18n";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Моя коллекция" };
export const dynamic = "force-dynamic";

export default async function MeineSammlungPage() {
  const session = await auth();
  if (!session || session.user?.role !== "customer") redirect("/kunde/anmelden");

  const [items, { t, locale }] = await Promise.all([
    ownedItemsFuerCustomer(session.user.id).catch(() => []),
    getDictionary(),
  ]);
  const bcp47 = locale === "en" ? "en-US" : "ru-RU";
  const fmtDatum = (iso: string) =>
    new Date(iso).toLocaleDateString(bcp47, { year: "numeric", month: "long", day: "numeric" });

  return (
    <div className="max-w-4xl space-y-8">
      <header>
        <p className="text-[11px] uppercase font-medium mb-2"
           style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ {t.kunde.sammlung_titel}
        </p>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(1.875rem, 3.5vw, 2.5rem)",
                     color: "var(--color-ink)", lineHeight: 1.05 }}>
          {t.kunde.sammlung_titel}
        </h1>
        <p className="text-sm mt-2"
           style={{ fontFamily: "var(--font-italic)", fontStyle: "italic", color: "var(--color-ink-soft)" }}>
          {items.length} {t.kunde.sammlung_count}
        </p>
      </header>

      {items.length === 0 ? (
        <div className="text-center py-16" style={{ background: "#fff", border: "1px solid var(--color-line)" }}>
          <p className="mb-5"
             style={{ fontFamily: "var(--font-italic)", fontStyle: "italic", color: "var(--color-ink-soft)" }}>
            {t.kunde.sammlung_leer}
          </p>
          <Link href="/katalog" className="btn-coral btn-coral-sm inline-flex items-center gap-2">
            {t.cart.zum_katalog} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {items.map(item => (
            <li key={item.order_item_id}>
              <SammlungKarte item={item} datumLabel={fmtDatum(item.gekauft_am)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
