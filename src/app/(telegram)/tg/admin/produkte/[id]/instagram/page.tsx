import { getWebAppSession } from "@/lib/telegram/webapp-session";
import { produktById } from "@/lib/db/produkte";
import { instagramPostsAlle } from "@/lib/db/instagram-archive";
import { TelegramAuthGate } from "../../../../auth-gate";
import { AdminBack, AdminNotAllowed } from "../../../_ui";
import { ProduktInstagramPanel } from "../instagram-panel";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Instagram-посты", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function TgAdminProduktInstagram({
  params,
}: { params: Promise<{ id: string }> }) {
  const session = await getWebAppSession();
  if (!session || session.role !== "admin") {
    return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  }

  const { id } = await params;
  const [produkt, posts] = await Promise.all([
    produktById(id),
    instagramPostsAlle().catch(() => []),
  ]);

  if (!produkt) {
    return (
      <TelegramAuthGate>
        <main className="flex min-h-[40dvh] flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-lg" style={{ fontFamily: "var(--font-sans)", color: "var(--tg-app-text)" }}>Товар не найден</p>
          <AdminBack href="/tg/admin/produkte" label="Товары" />
        </main>
      </TelegramAuthGate>
    );
  }

  return (
    <TelegramAuthGate>
      <main className="mx-auto max-w-xl space-y-4 p-4 pb-10">
        <AdminBack href={`/tg/admin/produkte/${produkt.id}`} label="Редактор товара" />
        <ProduktInstagramPanel
          produktId={produkt.id}
          allePosts={posts.map(post => ({
            id: post.id,
            shortcode: post.shortcode,
            typ: post.typ,
            titel: post.titel,
            kategorie_name: post.kategorie_name ?? null,
            produkt_id: post.produkt_id,
          }))}
        />
      </main>
    </TelegramAuthGate>
  );
}
