import { getModuleBase } from "@/lib/module-base-server";
import { requireModul } from "@/lib/db/operator-modules";
import Link from "next/link";
import { allePostsAdmin } from "@/lib/db/journal";
import { JournalNeuFormular } from "./journal-neu-formular";
import { BookOpen, ExternalLink, CheckCircle2, Edit } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Журнал" };
export const dynamic = "force-dynamic";

export default async function JournalAdminPage() {
  await requireModul("journal");
  const base = await getModuleBase();
  // Defensive: in Produktion kann die Migration 009_newsletter_journal noch
  // nicht angewendet sein → die Query wirft „relation does not exist". Statt
  // 500 zeigen wir einen Hinweis-State, damit die Seite überhaupt rendert.
  let posts: Awaited<ReturnType<typeof allePostsAdmin>> = [];
  let dbFehler: string | null = null;
  try {
    posts = await allePostsAdmin();
  } catch (err) {
    console.error("[admin/journal] allePostsAdmin failed:", err);
    dbFehler = err instanceof Error ? err.message : "Не удалось загрузить публикации";
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center gap-2">
        <BookOpen className="w-5 h-5 text-vintage-gold" />
        <div>
          <p className="text-vintage-gold text-xs tracking-widest">✦</p>
          <h1 className="font-serif text-2xl text-vintage-espresso">Journal</h1>
          <p className="text-vintage-dust text-xs font-sans mt-0.5">{posts.length} публикаций</p>
        </div>
      </div>

      <JournalNeuFormular />

      {dbFehler && (
        <div
          className="px-4 py-3 text-sm"
          style={{
            background: "rgba(232,112,58,0.08)",
            border:     "1px solid rgba(232,112,58,0.35)",
            color:      "var(--color-coral-deep, #A53E26)",
            borderRadius: "var(--radius-card)",
          }}
        >
          <p className="font-medium">База данных недоступна</p>
          <p className="text-xs mt-1 opacity-80">
            Таблица <code className="font-mono">sebo.journal_posts</code> не найдена — примените миграцию <code className="font-mono">009_newsletter_journal.sql</code>.
          </p>
          <p className="text-[10px] mt-1 opacity-60 font-mono">{dbFehler}</p>
        </div>
      )}

      {!dbFehler && posts.length === 0 ? (
        <div className="text-center py-12 bg-vintage-white border border-vintage-sand" style={{ borderRadius: "var(--radius-card)" }}>
          <BookOpen className="w-10 h-10 text-vintage-sand mx-auto mb-3" />
          <p className="font-serif text-vintage-brown">Публикаций пока нет</p>
        </div>
      ) : (
        <div className="space-y-2">
          {posts.map(p => (
            // Server-Komponente: KEIN onClick erlaubt + kein <a> in <a>. Daher
            // Zeile = <div>, Haupt-Link (Bearbeiten) + externer Link als Geschwister.
            <div key={p.id}
              className="flex items-center gap-4 p-4 bg-vintage-white border border-vintage-sand hover:border-vintage-brown transition-colors"
              style={{ borderRadius: "var(--radius-card)" }}>
              <Link href={`${base}/journal/${p.id}/edit`} className="flex items-center gap-4 flex-1 min-w-0">
                {p.cover_bild_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.cover_bild_url} alt="" className="w-14 h-14 object-cover bg-vintage-parchment flex-shrink-0" style={{ borderRadius: "var(--radius-vintage)" }} />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-serif text-vintage-espresso truncate">{p.titel}</p>
                    {p.veroeffentlicht ? (
                      <span className="flex items-center gap-1 px-2 py-0.5 text-xs bg-vintage-sage/10 text-vintage-sage" style={{ borderRadius: "var(--radius-vintage)" }}>
                        <CheckCircle2 className="w-3 h-3" /> Live
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-xs bg-vintage-dust/10 text-vintage-dust" style={{ borderRadius: "var(--radius-vintage)" }}>Черновик</span>
                    )}
                  </div>
                  <p className="text-xs text-vintage-dust font-sans mt-0.5 font-mono">/{p.slug}</p>
                </div>
                <Edit className="w-4 h-4 text-vintage-dust shrink-0" />
              </Link>
              {p.veroeffentlicht && (
                <a href={`/journal/${p.slug}`} target="_blank" rel="noopener noreferrer" className="text-vintage-dust hover:text-vintage-brown shrink-0">
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
