import { getWebAppSession } from "@/lib/telegram/webapp-session";
import { TelegramAuthGate } from "../../auth-gate";
import { AdminBack, AdminHeader, AdminEmpty, AdminNotAllowed } from "../_ui";
import { instagramPostsAlle, instagramKategorienAlle } from "@/lib/db/instagram-archive";
import { produkteListe } from "@/lib/db/produkte";
import { brandsAktiv } from "@/lib/db/brands";
import { InstagramCreate } from "./instagram-create";
import { InstagramList } from "./instagram-list";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Лента Instagram · Mini-App", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/* /tg/admin/instagram — Archiv verwalten: Links einfügen, kategorisieren, verknüpfen. */
export default async function TgAdminInstagram({
  searchParams,
}: { searchParams: Promise<{ new?: string }> }) {
  const session = await getWebAppSession();
  if (!session || session.role !== "admin") {
    return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  }
  const sp = await searchParams;
  const autoFocusCreate = sp.new === "1";

  const [posts, kategorien, produkteRes, brands] = await Promise.all([
    instagramPostsAlle().catch(() => []),
    instagramKategorienAlle().catch(() => []),
    produkteListe({ seite: 1, limit: 200, status: "aktiv" }).catch(() => ({ items: [] as Awaited<ReturnType<typeof produkteListe>>["items"] })),
    brandsAktiv().catch(() => []),
  ]);

  const katOptions   = kategorien.map(k => ({ value: String(k.id), label: k.name }));
  const prodOptions  = produkteRes.items.map(p => ({ value: p.id, label: p.name }));
  const brandOptions = brands.map(b => ({ value: b.id, label: b.name }));
  const unsortedCount = posts.filter(p => !p.kategorie_id).length;

  return (
    <TelegramAuthGate>
      <main className="p-4 pb-24">
        <AdminBack />
        <AdminHeader
          eyebrow="✦ Каталог"
          titel="Лента Instagram"
          sub={`${posts.length} постов · ${kategorien.length} категорий${unsortedCount > 0 ? ` · ${unsortedCount} без категории` : ""}`}
        />

        <div
          className="mb-4 p-3 text-xs leading-relaxed"
          style={{
            background: "var(--tg-app-surface)",
            border: "1px solid var(--tg-app-border)",
            borderRadius: 10,
            color: "var(--tg-app-label)",
          }}
        >
          <strong style={{ color: "var(--tg-app-text)" }}>Быстрый способ:</strong> отправьте ссылку на Reel (или <strong>видео с ссылкой в подписи</strong>)
          прямо в чат бота — бот сохранит публикацию, предложит категорию и сможет выложить настоящее видео в канал.
        </div>

        <InstagramCreate kategorien={katOptions} produkte={prodOptions} brands={brandOptions} autoFocus={autoFocusCreate} />

        {posts.length === 0 ? (
          <AdminEmpty text="Лента пуста. Отправьте ссылку боту или вставьте её выше." />
        ) : (
          <InstagramList
            posts={posts.map(p => ({
              id: p.id,
              permalink: p.permalink,
              shortcode: p.shortcode,
              typ: p.typ,
              aktiv: p.aktiv,
              kategorie_id: p.kategorie_id,
              kategorie_name: p.kategorie_name ?? null,
              produkt_id: p.produkt_id,
              brand_id: p.brand_id ?? null,
              titel: p.titel,
              kanal_gepostet_am: p.kanal_gepostet_am ?? null,
              bild_url: p.thumbnail_url ?? p.produkt_bild_url ?? null,
              has_telegram_video: Boolean(p.telegram_video_file_id),
            }))}
            kategorien={katOptions}
            produkte={prodOptions}
            brands={brandOptions}
          />
        )}
      </main>
    </TelegramAuthGate>
  );
}
