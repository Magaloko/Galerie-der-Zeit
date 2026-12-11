"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Film, Image as ImageIcon, Tv, Link2, Link2Off, Loader2 } from "lucide-react";
import { instagramPostUpdateAction } from "../../actions";
import { haptic } from "../../../fx";

type Post = {
  id:             string;
  shortcode:      string;
  typ:            string;
  titel:          string | null;
  kategorie_name: string | null;
  produkt_id:     string | null;
};

const TYP_ICON: Record<string, React.ElementType> = {
  reel: Film, tv: Tv, p: ImageIcon,
};
const TYP_LABEL: Record<string, string> = { reel: "Reel", tv: "IGTV", p: "Post" };

/* ──────────────────────────────────────────────────────────────────────────
 * ProduktInstagramPanel — verknüpfte Instagram-Posts verwalten.
 *
 * Wird auf der separaten Instagram-Unterseite des ProduktEditors gerendert.
 * Lädt keine eigenen Daten (Server liefert alle Posts) — nur Actions.
 *
 * Logik:
 *  - linked  = alle Posts deren produkt_id === produktId
 *  - unlinked = alle anderen Posts (können hier verknüpft werden)
 * ────────────────────────────────────────────────────────────────────────── */
export function ProduktInstagramPanel({
  produktId,
  allePosts,
}: {
  produktId: string;
  allePosts: Post[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const [selId, setSelId] = useState("");

  const linked   = allePosts.filter(p => p.produkt_id === produktId);
  const unlinked = allePosts.filter(p => p.produkt_id !== produktId);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    start(async () => {
      const r = await fn();
      if (r.ok) { haptic("success"); setFlash({ ok: true, text: msg }); router.refresh(); }
      else      { haptic("error");   setFlash({ ok: false, text: r.error ?? "Ошибка" }); }
      setTimeout(() => setFlash(null), 2200);
    });

  const unlink = (postId: string) =>
    run(() => instagramPostUpdateAction(postId, { produktId: null }), "Отвязано");

  const link = () => {
    if (!selId) return;
    run(() => instagramPostUpdateAction(selId, { produktId }), "Привязано");
    setSelId("");
  };

  return (
    <section aria-labelledby="instagram-posts-heading" className="tg-editor-card space-y-4 p-4">
      <div className="flex items-center gap-2">
        <Link2 aria-hidden="true" className="h-4 w-4" style={{ color: "var(--tg-admin-accent-text)" }} />
        <h1 id="instagram-posts-heading" className="text-base font-semibold" style={{ color: "var(--tg-app-text)" }}>Instagram-посты</h1>
      </div>

      {/* Verknüpfte Posts */}
      {linked.length === 0 ? (
        <p className="tg-editor-feedback tg-editor-feedback--hint px-3 py-2 text-sm" role="status">
          Нет связанных постов
        </p>
      ) : (
        <div className="space-y-1.5">
          {linked.map(p => {
            const Icon = TYP_ICON[p.typ] ?? ImageIcon;
            return (
              <div key={p.id} className="tg-editor-control flex items-center gap-2 px-3 py-2">
                <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--tg-admin-accent-text)" }} />
                <span className="tg-editor-chip shrink-0 px-1 py-0.5 text-sm uppercase"
                  style={{ letterSpacing: "normal" }}>
                  {TYP_LABEL[p.typ] ?? p.typ}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm">
                  {p.titel || p.shortcode}
                  {p.kategorie_name && (
                    <span className="ml-1.5 text-sm" style={{ color: "var(--tg-app-label)" }}>
                      · {p.kategorie_name}
                    </span>
                  )}
                </span>
                <button type="button" disabled={pending} onClick={() => unlink(p.id)}
                  aria-label={`Отвязать ${p.titel || p.shortcode}`}
                  className="tg-editor-chip flex min-h-11 min-w-11 shrink-0 items-center justify-center disabled:opacity-40"
                  style={{ color: "var(--tg-app-error)" }}>
                  {pending ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <Link2Off aria-hidden="true" className="h-3.5 w-3.5" />}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Neuen Post verknüpfen */}
      {unlinked.length > 0 && (
        <div className="flex gap-2">
          <select
            aria-label="Выбрать Instagram-пост"
            value={selId}
            onChange={e => setSelId(e.target.value)}
            className="tg-editor-control min-h-12 flex-1 px-3 py-2 text-sm"
          >
            <option value="">— выбрать пост —</option>
            {unlinked.map(p => (
              <option key={p.id} value={p.id}>
                {TYP_LABEL[p.typ] ?? p.typ}
                {p.kategorie_name ? ` · ${p.kategorie_name}` : ""}
                {" · "}
                {p.titel || p.shortcode}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selId || pending}
            onClick={link}
            className="tg-editor-chip tg-editor-chip--active flex min-h-12 items-center gap-1.5 px-3 py-2 text-sm font-medium disabled:opacity-40"
            style={{
              touchAction: "manipulation",
            }}>
            {pending ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <Link2 aria-hidden="true" className="h-3.5 w-3.5" />}
            Привязать
          </button>
        </div>
      )}

      {flash && (
        <p role={flash.ok ? "status" : "alert"} aria-live={flash.ok ? "polite" : "assertive"} aria-atomic="true"
          className={`tg-editor-feedback px-3 py-2 text-sm tg-editor-feedback--${flash.ok ? "success" : "error"}`}>
          {flash.text}
        </p>
      )}
    </section>
  );
}
