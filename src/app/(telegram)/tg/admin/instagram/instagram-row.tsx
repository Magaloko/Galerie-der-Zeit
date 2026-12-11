"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2, Eye, EyeOff, ExternalLink, Send, CheckCheck, Check, RefreshCw } from "lucide-react";
import { instagramPostUpdateAction, instagramPostDeleteAction, instagramPostInKanalTgAction, instagramPostRefreshCoverAction } from "../actions";
import { haptic } from "../../fx";

type Option = { value: string; label: string };

interface Props {
  id:                string;
  permalink:         string;
  shortcode:         string;
  typ:               string;
  aktiv:             boolean;
  kategorieId:       number | null;
  produktId:         string | null;
  brandId:           string | null;
  titel:             string | null;
  kanalGepostetAm:   string | null;
  bildUrl?:          string | null;
  hasTelegramVideo?: boolean;
  kategorien:        Option[];
  produkte:          Option[];
  brands:            Option[];
}

/* Eine Archiv-Zeile: Cover-Vorschau, Schnell-Kategorie-Chips bei unsortierten
 * Entwürfen, Titel-Edit, Kategorie/Produkt/Brand, aktiv-Toggle, в канал, löschen. */
export function InstagramRow(p: Props) {
  const router = useRouter();
  const [pending, start]  = useTransition();
  const [titelDraft, setTitelDraft] = useState(p.titel ?? "");
  const [flash, setFlash] = useState<string | null>(null);
  const [flashOk, setFlashOk] = useState(false);

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, showMsg = false) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        haptic("success");
        if (showMsg) {
          setFlashOk(true);
          setFlash(r.message ?? "Сохранено");
          setTimeout(() => setFlash(null), 2500);
        }
        router.refresh();
      } else {
        haptic("error");
        setFlashOk(false);
        setFlash(r.error ?? "Ошибка");
        setTimeout(() => setFlash(null), 2500);
      }
    });

  const titelDirty = titelDraft.trim() !== (p.titel ?? "").trim();

  const inputStyle: React.CSSProperties = {
    background: "var(--tg-app-control)", border: "1px solid var(--tg-app-border)",
    color: "var(--tg-app-text)",
  };

  const kanalLabel = p.kanalGepostetAm
    ? new Date(p.kanalGepostetAm).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })
    : null;

  return (
    <div className="p-3 space-y-2 overflow-hidden" style={{ background: "var(--tg-app-surface)", border: "1px solid var(--tg-app-border)", borderRadius: 12, opacity: p.aktiv ? 1 : 0.85 }}>
      <div className="flex items-center gap-2 min-w-0">
        {p.bildUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.bildUrl}
            alt=""
            className="w-10 h-10 object-cover shrink-0"
            style={{ borderRadius: 6, border: "1px solid var(--tg-app-border)" }}
          />
        )}
        <span className="text-xs px-1.5 py-0.5 shrink-0 uppercase font-medium" style={{ background: "var(--tg-app-control)", color: "var(--tg-app-text)", borderRadius: 4 }}>
          {p.typ}
        </span>
        {p.hasTelegramVideo && (
          <span
            className="shrink-0 text-[11px] px-1.5 py-0.5 font-medium"
            title="Видео прикреплено — в канал отправится видео"
            style={{ background: "var(--tg-app-control)", border: "1px solid var(--tg-graphic-green, #2d7051)", color: "var(--tg-graphic-green, #2d7051)", borderRadius: 4 }}
          >
            🎬 видео
          </span>
        )}
        <span className="text-sm font-mono truncate flex-1 min-w-0" style={{ color: "var(--tg-app-text)" }}>
          {p.titel || p.shortcode}
        </span>
        {!p.aktiv && (
          <span className="shrink-0 text-[11px] px-1.5 py-0.5 font-medium" style={{ background: "var(--tg-app-control)", border: "1px solid var(--tg-admin-accent-text)", color: "var(--tg-admin-accent-text)", borderRadius: 6 }}>
            скрыт
          </span>
        )}
        {kanalLabel && (
          <span className="shrink-0 flex items-center gap-0.5 text-xs" style={{ color: "var(--tg-graphic-green, #6b7c6b)" }}>
            <CheckCheck className="w-3 h-3" />
            {kanalLabel}
          </span>
        )}
        <a href={p.permalink} target="_blank" rel="noopener noreferrer" className="shrink-0" style={{ color: "var(--tg-admin-accent-text)" }}>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* 1-Tap-Kategorie-Chips bei noch nicht kategorisierten Posts → setzt Kategorie + veröffentlicht sofort */}
      {!p.kategorieId && p.kategorien.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {p.kategorien.map(k => (
            <button
              key={k.value}
              type="button"
              disabled={pending}
              onClick={() => run(() => instagramPostUpdateAction(p.id, { kategorieId: parseInt(k.value, 10), aktiv: true }), true)}
              className="px-2.5 py-1 text-xs font-medium disabled:opacity-40"
              style={{
                borderRadius: 999,
                touchAction: "manipulation",
                background: "var(--tg-app-control)",
                border: "1px solid var(--tg-admin-accent-text)",
                color: "var(--tg-admin-accent-text)",
              }}
            >
              + {k.label}
            </button>
          ))}
        </div>
      )}

      {/* Titel schnell bearbeiten */}
      <div className="flex gap-1.5 min-w-0">
        <input
          value={titelDraft}
          onChange={e => setTitelDraft(e.target.value)}
          placeholder="Заголовок поста…"
          className="flex-1 min-w-0 px-2.5 py-1.5 text-sm"
          style={inputStyle}
        />
        {titelDirty && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => instagramPostUpdateAction(p.id, { titel: titelDraft }), true)}
            aria-label="Сохранить заголовок"
            className="px-2.5 py-1.5 text-sm font-semibold shrink-0 disabled:opacity-40"
            style={{ background: "#e8703a", color: "#0f1430" }}
          >
            <Check className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <select
          value={p.kategorieId ? String(p.kategorieId) : ""}
          onChange={e => {
            const nextKat = e.target.value ? parseInt(e.target.value, 10) : null;
            run(() => instagramPostUpdateAction(p.id, {
              kategorieId: nextKat,
              ...(nextKat && !p.aktiv ? { aktiv: true } : {}),
            }));
          }}
          className="w-full min-w-0 px-2 py-1.5 text-sm" style={inputStyle}
        >
          <option value="">— категория —</option>
          {p.kategorien.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
        <select
          value={p.produktId ?? ""}
          onChange={e => run(() => instagramPostUpdateAction(p.id, { produktId: e.target.value || null }))}
          className="w-full min-w-0 px-2 py-1.5 text-sm" style={inputStyle}
        >
          <option value="">— товар —</option>
          {p.produkte.map(pr => <option key={pr.value} value={pr.value}>{pr.label}</option>)}
        </select>
      </div>

      <select
        value={p.brandId ?? ""}
        onChange={e => run(() => instagramPostUpdateAction(p.id, { brandId: e.target.value || null }))}
        className="w-full min-w-0 px-2 py-1.5 text-sm" style={inputStyle}
      >
        <option value="">— бренд —</option>
        {p.brands.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
      </select>

      <div className="flex flex-wrap gap-2">
        {/* Auto-Cover nachladen, falls noch kein Bild gespeichert */}
        {!p.bildUrl && (
          <button type="button" disabled={pending}
            onClick={() => run(() => instagramPostRefreshCoverAction(p.id), true)}
            title="Загрузить обложку из Instagram"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium disabled:opacity-40"
            style={{ letterSpacing: "normal", ...inputStyle }}>
            {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Обложка
          </button>
        )}

        {/* Aktiv-Toggle */}
        <button type="button" disabled={pending}
          onClick={() => run(() => instagramPostUpdateAction(p.id, { aktiv: !p.aktiv }))}
          className="flex-1 min-w-[110px] flex items-center justify-center gap-1.5 py-1.5 text-sm font-medium disabled:opacity-40"
          style={{ letterSpacing: "normal", ...inputStyle }}>
          {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : p.aktiv ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {p.aktiv ? "Скрыть" : "Показать"}
        </button>

        {/* В канал */}
        <button type="button" disabled={pending}
          onClick={() => run(() => instagramPostInKanalTgAction(p.id), true)}
          title={p.kanalGepostetAm ? `Уже в канале: ${new Date(p.kanalGepostetAm).toLocaleString("ru-RU")}` : "Поделиться в Telegram-канале"}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium disabled:opacity-40"
          style={{
            letterSpacing: "normal",
            background: "var(--tg-app-control)",
            border:     "1px solid var(--tg-app-border)",
            color:      p.kanalGepostetAm ? "var(--tg-graphic-green, #2d7051)" : "var(--tg-admin-accent-text)",
          }}>
          <Send className="w-3.5 h-3.5" />
          В канал
        </button>

        {/* Löschen */}
        <button type="button" disabled={pending}
          onClick={() => { if (confirm("Удалить из архива?")) run(() => instagramPostDeleteAction(p.id)); }}
          aria-label="Удалить"
          className="px-3 py-1.5 disabled:opacity-40"
          style={{ background: "var(--tg-app-control)", border: "1px solid var(--tg-app-border)", color: "var(--tg-admin-accent-text)" }}>
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {flash && (
        <p className="text-sm" style={{ color: flashOk ? "var(--tg-graphic-green, #2d7051)" : "var(--tg-admin-accent-text)" }}>
          {flash}
        </p>
      )}
    </div>
  );
}
