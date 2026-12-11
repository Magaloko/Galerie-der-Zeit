import { getModuleBase } from "@/lib/module-base-server";
import { notFound, redirect } from "next/navigation";
import { postById } from "@/lib/db/journal";
import { brandsAktiv } from "@/lib/db/brands";
import { JournalEditor } from "./journal-editor";
import { ExternalLink } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Редактировать публикацию" };
export const dynamic = "force-dynamic";

export default async function JournalEditPage({
  params,
}: { params: Promise<{ id: string }> }) {
  const base = await getModuleBase();
  const { id } = await params;
  // Defensive (wie die Journal-Liste): fehlt die Tabelle journal_posts in
  // Produktion (Migration 009 nicht angewendet) ODER ist die DB kurz weg, wirft
  // postById → sonst 500. Dann zurück zur Liste (die den Migrations-Hinweis zeigt).
  let post: Awaited<ReturnType<typeof postById>> = null;
  try {
    post = await postById(id);
  } catch (err) {
    console.error("[admin/journal/edit] postById failed:", err);
    redirect(`${base}/journal`);
  }
  if (!post) notFound();

  const brands = await brandsAktiv().catch(() => []);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex min-w-0 items-center gap-2 text-xs font-sans text-vintage-dust">
          <BackLink href={`${base}/journal`}>Journal</BackLink>
          <span>/</span>
          <span className="min-w-0 break-all font-mono text-vintage-gold">{post.slug}</span>
        </nav>
        {post.veroeffentlicht && (
          <a href={`/journal/${post.slug}`} target="_blank"
            className="flex items-center gap-1 text-xs font-sans text-vintage-brown hover:text-vintage-espresso transition-colors">
            Открыть на сайте <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      <JournalEditor post={post} brands={brands} />
    </div>
  );
}
