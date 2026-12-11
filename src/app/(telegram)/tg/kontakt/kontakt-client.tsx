"use client";

import { sourcingInquiry } from "@/lib/contact/sourcing-inquiry";
import { useEffect, useRef, useState } from "react";
import { contactPhotoError, CONTACT_PHOTO_TYPES, MAX_CONTACT_PHOTOS } from "@/lib/contact/photo-limits";
import Link from "next/link";
import {
  MessageCircle, Send, Check, AlertCircle, Loader2, ChevronLeft, Package, Camera, X,
} from "lucide-react";

interface Props {
  produktId:   string | null;
  produktName: string | null;
  /** Slug für korrekte Produkt-Links (Route ist /tg/produkt/[slug], NICHT id). */
  produktSlug?: string | null;
  /** "reserve" → Reservierungs-Anfrage (anderer Titel + vorbelegte Nachricht). */
  intent?:     string | null;
  embedded?: boolean;
  produktFoto?: string | null;
  igUrl?: string | null;
  igTitle?: string | null;
}

/* Vorschläge zum schnellen Antippen — werden an die Nachricht angehängt. */
const QUICK_REPLIES = [
  "Is the price negotiable?",
  "Are additional photos available?",
  "What are the dimensions and condition?",
  "Is worldwide shipping available?",
];

/* ──────────────────────────────────────────────────────────────────────────
 * KontaktClient — Direkt-Nachricht aus Mini-App.
 *
 * Form: 1 Textarea (Min 5 / Max 2000 Zeichen) + Submit.
 * Wenn produkt-Context → Banner oben mit Produkt-Name + Hint.
 * Nach Success → Confirmation-State mit Hinweis dass Kurator antwortet.
 *
 * initData für Auth ist client-side via window.Telegram.WebApp.initData
 * — keine Cookies, kein vorheriger Login nötig.
 *
 * Charakter-Counter zeigt verbleibende Zeichen, wird coral bei <100.
 * ────────────────────────────────────────────────────────────────────────── */
export function KontaktClient({ produktId, produktName, produktSlug, intent, embedded = false, produktFoto, igUrl, igTitle }: Props) {
  const Container = embedded ? 'div' : 'main';
  const sending = useRef(false);
  const istReserve = intent === "reserve";
  const istSourcing = intent === "sourcing";
  const istFindSimilar = intent === "find_similar";
  const istIg = intent === "ig" && !!igUrl;
  // Produkt-Link nur, wenn der Slug bekannt ist (Route = /tg/produkt/[slug]).
  const produktHref = produktSlug ? `/tg/produkt/${produktSlug}` : null;
  const igInitialText = istIg
    ? `Hello! I saw this Instagram post${igTitle ? ` “${igTitle}”` : ""} (${igUrl}). Is this piece available, or do you have something similar?`
    : "";
  const findSimilarText = istFindSimilar
    ? `Hello! I see that${produktName ? ` “${produktName}”` : " this piece"} has already been sold. Could you source a matching or similar piece for me?`
    : "";
  const [text,   setText]   = useState(
    istSourcing ? sourcingInquiry.nachricht : istFindSimilar ? findSimilarText : istIg ? igInitialText : istReserve && produktName ? `I would like to reserve: ${produktName}. ` : "",
  );
  const [busy,   setBusy]   = useState(false);
  const [status, setStatus] = useState<"idle" | "sent" | "error">("idle");
  const [error,  setError]  = useState<string | null>(null);
  const [photos, setPhotos] = useState<{ id: string; file: File; url: string }[]>([]);
  const photoRef = useRef(photos);
  const fileInput = useRef<HTMLInputElement>(null);
  const submission = useRef<{ fingerprint: string; id: string } | null>(null);
  useEffect(() => () => { photoRef.current.forEach(photo => URL.revokeObjectURL(photo.url)); }, []);
  const clearPhotos = () => {
    photoRef.current.forEach(photo => URL.revokeObjectURL(photo.url));
    photoRef.current = []; setPhotos([]);
  };
  const addPhotos = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    const problem = contactPhotoError([...photoRef.current.map(photo => photo.file), ...files]);
    if (problem) { setError(problem); setStatus("error"); return; }
    const next = [...photoRef.current, ...files.map(file => ({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) }))];
    photoRef.current = next; setPhotos(next); setError(null); setStatus("idle");
  };
  const removePhoto = (id: string) => {
    const removed = photoRef.current.find(photo => photo.id === id);
    if (removed) URL.revokeObjectURL(removed.url);
    const next = photoRef.current.filter(photo => photo.id !== id);
    photoRef.current = next; setPhotos(next);
  };

  const MAX = 2000;
  const remaining = MAX - text.length;

  // Vorschlag anhängen (mit Leerzeichen-Trenner), Cap auf MAX.
  const chipAnhaengen = (phrase: string) => {
    setText(prev => {
      const sep = prev.trim().length > 0 && !prev.endsWith(" ") ? " " : "";
      return (prev + sep + phrase).slice(0, MAX);
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending.current) return;
    setError(null);

    const selected = photoRef.current;
    const untouchedTemplate = istSourcing && text.trim() === sourcingInquiry.nachricht.trim();
    if (!selected.length && untouchedTemplate) { setError("Please describe the piece you are looking for."); setStatus("error"); return; }
    const tg = window.Telegram?.WebApp;
    if (!tg?.initData) {
      setError("Please open the Mini App via the Telegram bot.");
      setStatus("error");
      return;
    }
    if (text.trim().length < 5 && !selected.length) {
      setError("Message is too short.");
      setStatus("error");
      return;
    }

    sending.current = true; setBusy(true);
    try {
      const fingerprint = JSON.stringify([produktId, intent, text.trim(), selected.map(photo => photo.id)]);
      if (submission.current?.fingerprint !== fingerprint) submission.current = { fingerprint, id: crypto.randomUUID() };
      const fields = {
        text: !untouchedTemplate && text.trim().length > 0 ? text.trim() : istSourcing ? "Photos for bespoke European sourcing." : "Photos attached to inquiry.",
        produkt_id: produktId ?? undefined,
        betreff: istSourcing
          ? sourcingInquiry.betreff
          : istIg
            ? (igTitle ? `Instagram inquiry: ${igTitle}` : "Instagram post inquiry")
            : istReserve
              ? (produktName ? `Reservation request: ${produktName}` : "Reservation request")
              : (produktName ? `Inquiry: ${produktName}` : undefined),
        request_id: submission.current.id,
      };
      let body: FormData | string;
      let headers: Record<string, string>;
      if (selected.length) {
        body = new FormData();
        for (const [key, value] of Object.entries(fields)) if (value !== undefined) body.set(key, value);
        for (const photo of selected) body.append("photos", photo.file);
        headers = { "X-Telegram-Init-Data": tg.initData };
      } else {
        body = JSON.stringify({ ...fields, initData: tg.initData });
        headers = { "Content-Type": "application/json" };
      }
      const r = await fetch("/api/telegram/kontakt", {
        method:      "POST",
        headers,
        body,
        credentials: "include",
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setStatus("error");
        setError(data?.error ?? `HTTP ${r.status}`);
        return;
      }
      clearPhotos(); setStatus("sent");
      // Haptic
      try {
        const haptic = (tg as unknown as {
          HapticFeedback?: { notificationOccurred: (s: string) => void };
        }).HapticFeedback;
        haptic?.notificationOccurred("success");
      } catch {}
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  if (status === "sent") {
    return (
      <Container className={`p-4 ${embedded ? 'min-h-[50dvh]' : 'min-h-[70dvh]'} flex flex-col items-center justify-center text-center gap-4`}>
        <div
          className="inline-flex items-center justify-center"
          style={{
            width:        64,
            height:       64,
            background:   "rgba(127,140,90,0.12)",
            border:       "1px solid rgba(127,140,90,0.40)",
            borderRadius: "50%",
          }}
        >
          <Check className="w-8 h-8" style={{ color: "#52663F" }} />
        </div>
        <p
          className="text-[10px] uppercase font-medium"
          style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
        >
          ✓ Sent
        </p>
        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize:   24,
            color:      "var(--tg-theme-text-color, var(--color-ink))",
            lineHeight: 1.15,
          }}
        >
          Our curator will reply shortly
        </h1>
        <p
          className="text-sm max-w-xs"
          style={{
            fontFamily: "var(--font-italic)",
            fontStyle:  "italic",
            color:      "var(--tg-theme-hint-color, var(--color-ink-soft))",
            lineHeight: 1.6,
          }}
        >
          Your message has been received. We will reply right here in Telegram or by email if your account is linked.
        </p>
        {!embedded && <div className="flex gap-2 mt-4">
          <Link
            href="/tg"
            className="px-4 py-2 text-[11px] uppercase font-medium"
            style={{
              letterSpacing: "0.22em",
              background:    "var(--color-coral)",
              color:         "#fff",
              touchAction:   "manipulation",
            }}
          >
            Back to Catalog
          </Link>
          {produktHref && (
            <Link
              href={produktHref}
              className="px-4 py-2 text-[11px] uppercase font-medium"
              style={{
                letterSpacing: "0.22em",
                background:    "var(--tg-theme-section-bg-color, #fff)",
                border:        "1px solid var(--color-line)",
                color:         "var(--tg-theme-text-color, var(--color-ink))",
                touchAction:   "manipulation",
              }}
            >
              View Piece
            </Link>
          )}
        </div>}
      </Container>
    );
  }

  return (
    <Container className="p-4">
      {/* Back */}
      {!embedded && <Link
        href={produktHref ?? (istIg ? "/tg/instagram" : "/tg")}
        className="inline-flex items-center gap-1 mb-4 text-[11px] uppercase font-medium"
        style={{
          letterSpacing: "0.18em",
          color:         "var(--tg-theme-link-color, var(--color-coral))",
        }}
      >
        <ChevronLeft className="w-3 h-3" /> Back
      </Link>}

      {/* Header */}
      <header className="mb-5">
        <p
          className="text-[10px] uppercase font-medium mb-1"
          style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
        >
          ✦ Message
        </p>
        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize:   24,
            color:      "var(--tg-theme-text-color, var(--color-ink))",
            lineHeight: 1.15,
          }}
        >
          {istSourcing ? "Bespoke Sourcing in Europe" : istIg ? "Instagram Inquiry" : istReserve ? "Reserve Piece" : produktName ? "Inquire About Piece" : "Contact Our Curator"}
        </h1>
        <p
          className="mt-1 text-xs"
          style={{
            fontFamily: "var(--font-italic)",
            fontStyle:  "italic",
            color:      "var(--tg-theme-hint-color, var(--color-ink-soft))",
          }}
        >
          {istSourcing ? "Describe the piece you have in mind, your budget, and destination city. We will confirm sourcing options and terms; an inquiry does not create an order or reservation." : embedded ? "Ask a question about this piece. Your message goes directly to the Galerie der Zeit team." : "Share your question — brief or detailed. We usually reply within the day."}
        </p>
      </header>

      {/* Produkt-Context-Banner */}
      {produktName && (
        <div
          className="flex items-start gap-2.5 p-3 mb-4"
          style={{
            background: "var(--color-bone)",
            border:     "1px solid var(--color-line)",
            borderLeft: "3px solid var(--color-coral)",
          }}
        >
          {embedded && produktFoto
            // Public legacy image origins are also used by the discovery card.
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={produktFoto} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
            : <Package className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: "var(--color-coral)" }} />}
          <div className="min-w-0">
            <p
              className="text-[10px] uppercase font-medium"
              style={{ letterSpacing: "0.22em", color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}
            >
              {istReserve ? "Piece reservation" : "Regarding"}
            </p>
            <p
              className={embedded ? 'text-sm break-words' : 'text-sm truncate'}
              style={{
                fontFamily: "var(--font-display)",
                color:      "var(--tg-theme-text-color, var(--color-ink))",
              }}
            >
              {produktName}
            </p>
          </div>
        </div>
      )}

      {/* Form */}
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span
            className="block mb-1.5 text-[10px] uppercase font-medium"
            style={{ letterSpacing: "0.22em", color: "var(--tg-theme-hint-color, var(--color-ink-soft))" }}
          >
            Message
          </span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX))}
            disabled={busy}
            required={!photos.length}
            rows={6}
            placeholder={
              produktName
                ? "For example: is the price negotiable? Are additional photos or measurements available?"
                : "Tell us what you are looking for…"
            }
            className="w-full p-3 text-sm focus:outline-none resize-y"
            style={{
              background:  "var(--color-bone)",
              border:      "1px solid var(--color-line)",
              color:       "var(--tg-theme-text-color, var(--color-ink))",
              minHeight:   120,
              touchAction: "manipulation",
            }}
          />
          <p
            className="text-[10px] text-right mt-1"
            style={{
              color: remaining < 100
                ? "var(--color-coral)"
                : "var(--tg-theme-hint-color, var(--color-ink-mute))",
            }}
          >
            {remaining} / {MAX}
          </p>
        </label>

        <div className="space-y-2">
          <input ref={fileInput} type="file" multiple accept={CONTACT_PHOTO_TYPES.join(",")} hidden disabled={busy}
            aria-label="Select photos" onChange={addPhotos} />
          <button type="button" disabled={busy || photos.length >= MAX_CONTACT_PHOTOS} onClick={() => fileInput.current?.click()}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
            style={{ borderColor: "var(--color-line)", color: "var(--tg-theme-text-color, var(--color-ink))" }}>
            <Camera size={18} aria-hidden="true" />Add photos{photos.length ? ` · ${photos.length}/${MAX_CONTACT_PHOTOS}` : ""}
          </button>
          <p className="text-xs" style={{ color: "var(--tg-theme-hint-color, var(--color-ink-soft))" }}>Up to 3 photos · JPEG, PNG, or WebP · max 10 MB each</p>
          {photos.length > 0 && <div className="grid grid-cols-3 gap-2" aria-label="Selected photos">
            {photos.map((photo, index) => <div key={photo.id} className="relative min-w-0 overflow-hidden rounded-lg border" style={{ borderColor: "var(--color-line)" }}>
              {/* Local previews do not pass through the public image optimizer. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt={`Photo ${index + 1}`} className="aspect-square w-full object-cover" />
              <button type="button" disabled={busy} onClick={() => removePhoto(photo.id)} aria-label={`Remove photo ${index + 1}`}
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-bl-lg bg-black/70 text-white disabled:opacity-40"><X size={18} aria-hidden="true" /></button>
            </div>)}
          </div>}
        </div>

        {/* Schnell-Vorschläge (nur bei Produkt-Frage, nicht bei Reservierung) */}
        {produktName && !istReserve && (
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REPLIES.map(q => (
              <button
                key={q}
                type="button"
                onClick={() => chipAnhaengen(q)}
                disabled={busy}
                className={`px-2.5 py-1 text-[11px] disabled:opacity-40 ${embedded ? 'min-h-11' : ''}`}
                style={{
                  background:   "var(--tg-theme-section-bg-color, #fff)",
                  border:       "1px solid var(--color-line)",
                  color:        "var(--tg-theme-text-color, var(--color-ink-soft))",
                  borderRadius: 999,
                  touchAction:  "manipulation",
                }}
              >
                + {q}
              </button>
            ))}
          </div>
        )}

        {error && status === "error" && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2.5 text-xs"
            style={{
              background: "rgba(232,112,58,0.08)",
              border:     "1px solid rgba(232,112,58,0.35)",
              color:      "var(--color-coral-deep, #A53E26)",
            }}
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={busy || (!photos.length && (text.trim().length < 5 || (istSourcing && text.trim() === sourcingInquiry.nachricht.trim())))}
          className="w-full flex items-center justify-center gap-2 py-3 text-[11px] uppercase font-medium transition-opacity disabled:opacity-40"
          style={{
            letterSpacing: "0.22em",
            background:    "var(--color-coral)",
            color:         embedded ? '#171b27' : '#fff',
            fontSize:      embedded ? 14 : undefined,
            minHeight:     48,
            touchAction:   "manipulation",
          }}
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          {busy ? "Sending…" : "Send"}
        </button>

        <p
          className="text-[10px] text-center"
          style={{
            fontFamily: "var(--font-italic)",
            fontStyle:  "italic",
            color:      "var(--tg-theme-hint-color, var(--color-ink-mute))",
          }}
        >
          <MessageCircle className="w-3 h-3 inline mr-1" style={{ verticalAlign: -1 }} />
          Messages are only visible to the Galerie der Zeit team.
        </p>
      </form>
    </Container>
  );
}
