import { normalizeProductLocation } from "@/lib/product-location";
import { getWebAppSession } from "@/lib/telegram/webapp-session";
import { TelegramAuthGate } from "../../../auth-gate";
import { AdminBack, AdminNotAllowed } from "../../_ui";
import { produktById } from "@/lib/db/produkte";
import { bilderFuerProdukt } from "@/lib/db/bilder";
import { alleKategorienAdmin } from "@/lib/db/kategorien";
import { ProduktEditor } from "./editor-client";
import type { Metadata } from "next";
import { query } from '@/lib/db';

export const metadata: Metadata = { title: "Редактор товара", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function TgAdminProduktEdit({
  params,
}: { params: Promise<{ id: string }> }) {
  const session = await getWebAppSession();
  if (!session || session.role !== "admin") {
    return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  }
  const { id } = await params;

  const [p, bilder, kategorien, intake] = await Promise.all([
    produktById(id),
    bilderFuerProdukt(id).catch(() => []),
    alleKategorienAdmin().catch(() => []),
    query<{ pending: number; failed: number }>(
      `SELECT COUNT(*) FILTER (WHERE r.status='pending')::int AS pending,
       COUNT(*) FILTER (WHERE r.status='failed')::int AS failed
       FROM sebo.tg_photo_receipts r JOIN sebo.tg_photo_groups g ON g.id=r.group_id WHERE g.produkt_id=$1`, [id],
    ),
  ]);

  if (!p) {
    return (
      <TelegramAuthGate>
        <main className="p-6 text-center min-h-[40dvh] flex flex-col items-center justify-center gap-3">
          <p style={{ fontFamily: "var(--font-sans)", fontSize: 18, color: "var(--color-ink)" }}>Товар не найден</p>
          <AdminBack href="/tg/admin/produkte" label="Товары" />
        </main>
      </TelegramAuthGate>
    );
  }

  return (
    <TelegramAuthGate>
      <main className="mx-auto max-w-xl p-4 pb-10">
        <ProduktEditor
          channelError={p.kanal_sync_fehler ?? null}
          intake={intake.rows[0] ?? { pending: 0, failed: 0 }}
          produkt={{
            id:               p.id,
            slug:             p.slug,
            name:             p.name,
            artikel_code:     p.artikel_code,
            preis:            Number(p.preis),
            originalpreis:    p.originalpreis != null ? Number(p.originalpreis) : null,
            waehrung:         normalizeCurrency(p.waehrung),
            kurzbeschreibung: p.kurzbeschreibung,
            beschreibung:     p.beschreibung,
            kategorie_id:     p.kategorie_id,
            zustand:          p.zustand,
            era:              p.era,
            material:         p.material,
            herkunft:         p.herkunft,
            versandstandort:  normalizeProductLocation(p.meta?.versandstandort),
            lagerbestand:     p.lagerbestand,
            featured:         p.featured,
            aktiv:            p.aktiv,
            b2c_mode:         p.b2c_mode,
            tags:             Array.isArray(p.tags) ? p.tags : [],
          }}
          bilder={bilder.map(b => ({ id: b.id, url: b.url_thumb ?? b.url, urlFull: b.url, ist_hauptbild: b.ist_hauptbild }))}
          kategorien={kategorien.map(k => ({ id: k.id, name: k.name }))}
        />
      </main>
    </TelegramAuthGate>
  );
}

function normalizeCurrency(value: string | null | undefined): "KZT" | "EUR" | "USD" | "RUB" {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}
