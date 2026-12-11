"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  ShoppingBag,
  Tv,
  X,
} from "lucide-react";
import { InstagramIcon } from "@/components/produkte/instagram-icon";

interface WebPost {
  id:             string;
  permalink:      string;
  shortcode:      string;
  typ:            "p" | "reel" | "tv" | "story";
  titel:          string | null;
  kategorie_name: string | null;
  produkt_slug:   string | null;
  produkt_name:   string | null;
  bild_url:       string | null;
}

const TYP_LABEL: Record<WebPost["typ"], string> = {
  p:     "Post",
  reel:  "Reel",
  tv:    "IGTV",
  story: "Сторис",
};

function typIcon(typ: WebPost["typ"]) {
  return typ === "reel" ? Film : typ === "tv" ? Tv : ImageIcon;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Web-Instagram-Archiv — kompaktes IG-Profil-Grid statt offizieller Embeds.
 *
 * Die offiziellen Instagram-Embeds sind groß, script-lastig und optisch schwer
 * kontrollierbar. Hier zeigen wir kuratierte Cover-Kacheln im Profil-Look;
 * Instagram selbst wird erst über den externen Link geöffnet.
 * ────────────────────────────────────────────────────────────────────────── */
export function InstagramWebClient({ posts }: { posts: WebPost[] }) {
  const [active, setActive] = useState<WebPost | null>(null);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [active]);

  if (posts.length === 0) {
    return (
      <p className="text-center text-vintage-dust font-sans py-16">
        В этой категории пока нет постов.
      </p>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5 sm:gap-2">
        {posts.map((post) => (
          <article key={post.id} className="min-w-0">
            <GridTile post={post} onOpen={() => setActive(post)} />
            {post.produkt_slug && (
              <Link
                href={`/katalog/${post.produkt_slug}`}
                className="flex min-h-11 items-center gap-2 px-2 py-3 font-sans text-sm text-vintage-cream underline decoration-vintage-gold/60 underline-offset-4 transition-colors hover:text-vintage-gold"
              >
                <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="break-words">{productLinkLabel(post)}</span>
              </Link>
            )}
          </article>
        ))}
      </div>

      {active && <DetailDialog post={active} onClose={() => setActive(null)} />}
    </>
  );
}

function productLinkLabel(post: WebPost): string {
  const name = post.produkt_name?.trim() || post.titel?.trim();
  return name ? `К товару: ${name}` : "Посмотреть товар";
}

function GridTile({ post, onOpen }: { post: WebPost; onOpen: () => void }) {
  const Icon = typIcon(post.typ);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative block w-full overflow-hidden border border-vintage-sand/25 bg-vintage-brown text-left"
      style={{ aspectRatio: "1/1", borderRadius: "var(--radius-card)" }}
      aria-label={post.titel ? `Открыть ${post.titel}` : `Открыть Instagram ${post.shortcode}`}
    >
      {post.bild_url ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.bild_url}
            alt={post.titel ?? post.shortcode}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-vintage-ink/0 transition-colors group-hover:bg-vintage-ink/24" />
        </>
      ) : (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center"
          style={{
            background: "linear-gradient(135deg,#f09433 0%,#e6683c 25%,#dc2743 50%,#cc2366 75%,#bc1888 100%)",
          }}
        >
          <InstagramIcon className="h-7 w-7" style={{ color: "rgba(255,255,255,0.92)" }} />
          <span className="line-clamp-3 font-serif text-sm leading-tight text-white">
            {post.titel || post.shortcode}
          </span>
        </div>
      )}

      <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center bg-vintage-ink/55 backdrop-blur-sm">
        <Icon className="h-3.5 w-3.5 text-white" />
      </span>

      {post.produkt_slug && (
        <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center bg-vintage-gold">
          <ShoppingBag className="h-3.5 w-3.5 text-white" />
        </span>
      )}

      {(post.titel || post.kategorie_name) && (
        <div className="absolute inset-x-0 bottom-0 translate-y-1 p-3 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
          <div className="absolute inset-0 bg-gradient-to-t from-vintage-ink/88 to-transparent" />
          <div className="relative">
            {post.kategorie_name && (
              <p className="mb-1 truncate font-sans text-[10px] uppercase tracking-[0.18em] text-vintage-cream/70">
                {post.kategorie_name}
              </p>
            )}
            {post.titel && (
              <p className="line-clamp-2 font-serif text-sm leading-tight text-white">
                {post.titel}
              </p>
            )}
          </div>
        </div>
      )}
    </button>
  );
}

function DetailDialog({ post, onClose }: { post: WebPost; onClose: () => void }) {
  const Icon = typIcon(post.typ);

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-vintage-ink/75 px-3 py-3 sm:items-center sm:px-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={post.titel ?? "Instagram post"}
    >
      <div
        className="w-full max-w-3xl overflow-hidden bg-vintage-espresso shadow-vintage-xl"
        style={{ borderRadius: "var(--radius-card)" }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-vintage-sand/35 px-4 py-3">
          <span className="flex items-center gap-2 font-sans text-[11px] uppercase tracking-[0.18em] text-vintage-dust">
            <Icon className="h-3.5 w-3.5 text-vintage-gold" />
            {TYP_LABEL[post.typ]}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center text-vintage-cream/70 transition-colors hover:text-white"
            aria-label="Закрыть"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid max-h-[82dvh] overflow-y-auto sm:grid-cols-[minmax(0,1fr)_20rem]">
          <div
            className="relative w-full bg-vintage-brown"
            style={{ aspectRatio: "1/1" }}
          >
            {post.bild_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={post.bild_url}
                alt={post.titel ?? post.shortcode}
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <div
                className="absolute inset-0 flex items-center justify-center"
                style={{
                  background: "linear-gradient(135deg,#f09433 0%,#e6683c 25%,#dc2743 50%,#cc2366 75%,#bc1888 100%)",
                }}
              >
                <InstagramIcon className="h-14 w-14" style={{ color: "rgba(255,255,255,0.92)" }} />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-5 p-5">
            <div>
              {post.kategorie_name && (
                <p className="eyebrow mb-2">{post.kategorie_name}</p>
              )}
              <h2 className="font-serif text-2xl leading-tight text-vintage-white">
                {post.titel || post.shortcode}
              </h2>
            </div>

            <div className="mt-auto flex flex-col gap-2">
              <a
                href={post.permalink}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-coral btn-coral-sm w-full"
              >
                <ExternalLink className="h-4 w-4" />
                Открыть в Instagram
              </a>

              {post.produkt_slug && (
                <Link
                  href={`/katalog/${post.produkt_slug}`}
                  className="inline-flex w-full items-center justify-center gap-2 border border-vintage-sand/45 px-4 py-2.5 font-sans text-xs uppercase tracking-[0.18em] text-vintage-cream transition-colors hover:border-vintage-gold hover:text-vintage-gold"
                  style={{ borderRadius: "var(--radius-button)" }}
                >
                  <ShoppingBag className="h-4 w-4" />
                  {productLinkLabel(post)}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
