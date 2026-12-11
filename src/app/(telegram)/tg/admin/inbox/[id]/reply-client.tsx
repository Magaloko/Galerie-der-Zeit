"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Send, Check, AlertCircle, Loader2 } from "lucide-react";
import { haptic } from "../../../fx";

interface Props {
  leadId:      string;
  channel:     "telegram" | "email";
  kontaktName: string;
}

/* Vorlagen zum schnellen Antippen — ersetzen den Entwurf (mit Bestätigung,
 * falls schon Text getippt wurde). */
const TEMPLATES: { label: string; text: string }[] = [
  { label: "Доступен",  text: "Здравствуйте! Да, этот предмет ещё доступен. " },
  { label: "Бронь 48ч", text: "Могу отложить его для вас на 48 часов. Подтвердите, пожалуйста. " },
  { label: "Продан",    text: "К сожалению, этот предмет уже продан. Но у нас есть похожие — подскажу с радостью. " },
  { label: "Спасибо",   text: "Спасибо за интерес к Galerie der Zeit! " },
];

/* ──────────────────────────────────────────────────────────────────────────
 * LeadReplyClient — Inline-Reply-Form im Mini-App-Admin.
 *
 * Sendet via /api/telegram/admin/reply. Kanal (telegram/email) wird vom
 * Server bestimmt + hier nur als Label angezeigt. Nach Erfolg: Success-
 * Banner + router.refresh damit die neue outbound-Message in der
 * Conversation erscheint.
 * ────────────────────────────────────────────────────────────────────────── */
export function LeadReplyClient({ leadId, channel, kontaktName }: Props) {
  const replyId = useId();
  const router = useRouter();
  const [text,   setText]   = useState("");
  const [busy,   setBusy]   = useState(false);
  const [done,   setDone]   = useState(false);
  const [error,  setError]  = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const tg = window.Telegram?.WebApp;
    if (!tg?.initData) { setError("Откройте через Telegram."); return; }
    if (text.trim().length < 1) return;

    setBusy(true);
    try {
      const r = await fetch("/api/telegram/admin/reply", {
        method:      "POST",
        headers:     { "Content-Type": "application/json" },
        body:        JSON.stringify({ initData: tg.initData, lead_id: leadId, text: text.trim() }),
        credentials: "include",
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { setError(data?.error ?? `HTTP ${r.status}`); return; }
      setDone(true);
      setText("");
      haptic("success");
      // Conversation neu laden (neue outbound-Message anzeigen)
      setTimeout(() => router.refresh(), 600);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Сетевая ошибка");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div
        className="flex items-center gap-2 p-3 text-sm"
        style={{
          background: "rgba(127,140,90,0.10)",
          border:     "1px solid rgba(127,140,90,0.40)",
          color:      "var(--tg-app-success)",
        }}
      >
        <Check className="w-4 h-4 shrink-0" />
        Ответ отправлен ({channel === "telegram" ? "Telegram" : "e-mail"}).
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="tg-inbox-composer space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={replyId}
          className="text-sm font-medium"
          style={{ letterSpacing: "normal", color: "var(--tg-app-label)" }}
        >
          Ответить · {kontaktName}
        </label>
        <span
          className="text-sm font-medium px-1.5 py-0.5"
          style={{
            letterSpacing: "normal",
            background: channel === "telegram" ? "rgba(38,163,238,0.12)" : "var(--tg-app-control)",
            color:      "var(--tg-app-text)",
          }}
        >
          {channel === "telegram" ? "→ Telegram" : "→ E-mail"}
        </span>
      </div>

      {/* Schnell-Vorlagen */}
      <div className="flex flex-wrap gap-1.5">
        {TEMPLATES.map(t => (
          <button
            key={t.label}
            type="button"
            disabled={busy}
            onClick={() => {
              if (text.trim().length > 0 && !window.confirm("Заменить текущий текст шаблоном?")) return;
              setText(t.text);
              haptic("light");
            }}
            className="px-2.5 py-1 text-sm disabled:opacity-40"
            style={{
              background:   "var(--tg-app-control)",
              border:       "1px solid var(--tg-app-border)",
              color:        "var(--tg-app-label)",
              borderRadius: 999,
              touchAction:  "manipulation",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <textarea
        id={replyId}
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 4000))}
        disabled={busy}
        rows={4}
        placeholder="Напишите ответ…"
        className="w-full p-3 text-sm focus:outline-none resize-y"
        style={{
          background:  "var(--tg-app-control)",
          border:      "1px solid var(--tg-app-border)",
          color:       "var(--tg-app-text)",
          minHeight:   90,
          touchAction: "manipulation",
        }}
      />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 p-2.5 text-sm"
          style={{
            background: "rgba(232,112,58,0.08)",
            border:     "1px solid rgba(232,112,58,0.35)",
            color:      "var(--tg-app-error)",
          }}
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={busy || text.trim().length < 1}
        className="w-full flex items-center justify-center gap-2 py-3 text-sm font-medium transition-opacity disabled:opacity-40"
        style={{
          letterSpacing: "normal",
          background:    "var(--color-coral)",
          color:         "var(--tg-app-on-accent)",
          minHeight:     48,
          touchAction:   "manipulation",
        }}
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        {busy ? "Отправка…" : "Отправить ответ"}
      </button>
    </form>
  );
}
