"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2, Check, ImagePlus, X, Film, Upload, Link2 } from "lucide-react";
import { instagramPostCreateAction, instagramKategorieCreateAction, instagramThumbnailUploadAction, instagramMediaUploadAction, instagramDirectCreateAction } from "../actions";
import { parseInstagramCategoryName } from "@/lib/utils/instagram-categories";
import { haptic } from "../../fx";

type Option = { value: string; label: string };

/* Neuen Archiv-Post anlegen: Embed/URL einfügen → Kategorie + optional Produkt
 * + optional Titel. Inline „neue Kategorie". */
export function InstagramCreate({
  kategorien, produkte, brands, autoFocus = false,
}: { kategorien: Option[]; produkte: Option[]; brands: Option[]; autoFocus?: boolean }) {
  const router = useRouter();
  const [mode, setMode]         = useState<"media" | "link">("media");
  const [directTyp, setDirectTyp] = useState<"story" | "reel" | "p">("story");
  const [mediaFiles, setMediaFiles] = useState<{ url: string; kind: "image" | "video" }[]>([]);
  const [mediaBusy, setMediaBusy] = useState(false);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const [embed, setEmbed]       = useState("");
  const [kat, setKat]           = useState("");
  const [prod, setProd]         = useState("");
  const [brand, setBrand]       = useState("");
  const [titel, setTitel]       = useState("");
  const [neueKat, setNeueKat]   = useState("");
  const [neueKatEltern, setNeueKatEltern] = useState("");
  const [katOffen, setKatOffen] = useState(false);

  const topLevelNamen = Array.from(
    new Set(
      kategorien.map(k => {
        const parsed = parseInstagramCategoryName(k.label);
        return parsed.parentName ?? parsed.label;
      }),
    ),
  );
  const [cover, setCover]       = useState("");           // hochgeladene Cover-URL
  const [coverBusy, setCoverBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const embedRef = useRef<HTMLTextAreaElement>(null);
  const [pending, start]        = useTransition();
  const [flash, setFlash]       = useState<{ t: "ok" | "err"; m: string } | null>(null);

  useEffect(() => {
    if (autoFocus) embedRef.current?.focus();
  }, [autoFocus]);

  const onCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = "";
    if (!file) return;
    setCoverBusy(true);
    const fd = new FormData();
    fd.set("file", file);
    const r = await instagramThumbnailUploadAction(fd);
    setCoverBusy(false);
    if (r.ok) { haptic("success"); setCover(r.url); }
    else { haptic("error"); setFlash({ t: "err", m: r.error }); }
  };

  const onMediaFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (e.target) e.target.value = "";
    if (files.length === 0) return;
    setMediaBusy(true);
    setFlash(null);
    const added: { url: string; kind: "image" | "video" }[] = [];
    for (const file of files.slice(0, 20)) {
      const fd = new FormData();
      fd.set("file", file);
      const r = await instagramMediaUploadAction(fd);
      if (r.ok) {
        added.push({ url: r.url, kind: r.mediaKind });
      } else {
        haptic("error");
        setFlash({ t: "err", m: `${file.name}: ${r.error}` });
      }
    }
    setMediaBusy(false);
    if (added.length > 0) {
      haptic("success");
      setMediaFiles(prev => [...prev, ...added].slice(0, 20));
    }
  };

  const create = () => start(async () => {
    const r = mode === "media"
      ? await instagramDirectCreateAction({
          typ:         directTyp,
          urls:        mediaFiles.map(m => m.url),
          kategorieId: kat ? parseInt(kat, 10) : null,
          produktId:   prod || null,
          brandId:     brand || null,
          titel:       titel || null,
        })
      : await instagramPostCreateAction({
          embedOderUrl: embed,
          kategorieId:  kat ? parseInt(kat, 10) : null,
          produktId:    prod || null,
          brandId:      brand || null,
          titel:        titel || null,
          thumbnailUrl: cover || null,
        });
    if (r.ok) {
      haptic("success");
      setFlash({ t: "ok", m: r.message ?? "Добавлено" });
      setEmbed(""); setTitel(""); setProd(""); setBrand(""); setCover(""); setMediaFiles([]);
      setTimeout(() => { setFlash(null); router.refresh(); }, 900);
    } else {
      haptic("error");
      setFlash({ t: "err", m: r.error });
    }
  });

  const katErstellen = () => start(async () => {
    const r = await instagramKategorieCreateAction(neueKat, neueKatEltern || null);
    if (r.ok) {
      haptic("success");
      setFlash({ t: "ok", m: r.message ?? "Создано" });
      setNeueKat("");
      setNeueKatEltern("");
      setKatOffen(false);
      router.refresh();
    } else {
      haptic("error");
      setFlash({ t: "err", m: r.error });
    }
  });

  const inputStyle: React.CSSProperties = {
    background: "var(--tg-app-control)", border: "1px solid var(--tg-app-border)",
    color: "var(--tg-app-text)",
  };

  const primaryBtnStyle: React.CSSProperties = {
    background: "#e8703a",
    color: "#0f1430",
    fontWeight: 600,
  };

  return (
    <div
      className="p-3 space-y-2 mb-4 overflow-hidden"
      style={{
        background: "var(--tg-app-surface)",
        border: autoFocus ? "1.5px solid var(--tg-admin-accent-text)" : "1px solid var(--tg-app-border)",
        borderRadius: 12,
      }}
    >
      <p className="text-xs font-semibold uppercase" style={{ letterSpacing: "0.1em", color: "var(--tg-admin-accent-text)" }}>
        ➕ Добавить в Instagram-ленту
      </p>

      {/* Переключатель: Загрузить с телефона (Сторис/Рилс/Пост) vs По ссылке */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl" style={{ background: "var(--tg-app-control)", border: "1px solid var(--tg-app-border)" }}>
        <button
          type="button"
          onClick={() => setMode("media")}
          className="flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg transition-colors"
          style={mode === "media" ? primaryBtnStyle : { color: "var(--tg-app-text)" }}
        >
          <Upload className="w-3.5 h-3.5" /> Сторис / Медиа
        </button>
        <button
          type="button"
          onClick={() => setMode("link")}
          className="flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg transition-colors"
          style={mode === "link" ? primaryBtnStyle : { color: "var(--tg-app-text)" }}
        >
          <Link2 className="w-3.5 h-3.5" /> По ссылке IG
        </button>
      </div>

      {mode === "media" ? (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            {([
              ["story", "Сторис"],
              ["reel", "Reel"],
              ["p", "Пост"],
            ] as const).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setDirectTyp(val)}
                className="py-1.5 text-xs font-medium rounded-lg border transition-colors"
                style={{
                  borderColor: directTyp === val ? "#e8703a" : "var(--tg-app-border)",
                  background: directTyp === val ? "rgba(232,112,58,0.16)" : "var(--tg-app-control)",
                  color: directTyp === val ? "#e8703a" : "var(--tg-app-text)",
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          {mediaFiles.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {mediaFiles.map((m, idx) => (
                <div key={`${m.url}-${idx}`} className="relative shrink-0" style={{ width: 62, height: 84 }}>
                  {m.kind === "video" ? (
                    <div className="w-full h-full flex flex-col items-center justify-center rounded-lg text-[10px]"
                         style={{ background: "#141a33", border: "1px solid var(--tg-app-border)", color: "#fff" }}>
                      <Film className="w-4 h-4 mb-0.5" style={{ color: "#e8703a" }} />
                      Видео
                    </div>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={m.url} alt="" className="w-full h-full object-cover rounded-lg" style={{ border: "1px solid var(--tg-app-border)" }} />
                  )}
                  <button
                    type="button"
                    onClick={() => setMediaFiles(prev => prev.filter((_, i) => i !== idx))}
                    className="absolute -top-1.5 -right-1.5 p-0.5 rounded-full"
                    style={{ background: "#e8703a" }}
                    aria-label="Удалить файл"
                  >
                    <X className="w-3 h-3" style={{ color: "#0f1430" }} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <label
            className="w-full flex items-center justify-center gap-2 py-3 px-3 text-sm font-medium rounded-xl border border-dashed cursor-pointer"
            style={{ ...inputStyle, opacity: mediaBusy ? 0.6 : 1 }}
          >
            {mediaBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
            <span>{mediaBusy ? "Загрузка…" : mediaFiles.length > 0 ? `Добавить ещё (${mediaFiles.length} выбрано)` : "Выбрать фото или видео (можно пачкой)"}</span>
            <input ref={mediaInputRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={onMediaFiles} disabled={mediaBusy} />
          </label>
        </div>
      ) : (
        <textarea
          ref={embedRef}
          value={embed}
          onChange={e => setEmbed(e.target.value)}
          rows={3}
          placeholder="Вставьте ссылку на Reel или пост Instagram…"
          className="w-full min-w-0 px-2.5 py-2 text-sm resize-y"
          style={{ ...inputStyle, minHeight: 72 }}
        />
      )}
      <input
        value={titel}
        onChange={e => setTitel(e.target.value)}
        placeholder="Заголовок (необязательно)"
        className="w-full min-w-0 px-2.5 py-2 text-sm"
        style={inputStyle}
      />
      <div className="flex gap-2">
        <select value={kat} onChange={e => setKat(e.target.value)} className="flex-1 min-w-0 px-2.5 py-2 text-sm" style={inputStyle}>
          <option value="">— категория —</option>
          {kategorien.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
        <button type="button" onClick={() => setKatOffen(o => !o)} aria-label="Новая категория" className="shrink-0 px-3 py-2 text-sm uppercase" style={inputStyle}>
          <Plus className="w-4 h-4" />
        </button>
      </div>
      {katOffen && (
        <div className="p-2.5 space-y-2" style={{ background: "var(--tg-app-control)", border: "1px solid var(--tg-app-border)", borderRadius: 10 }}>
          <p className="text-xs font-medium" style={{ color: "var(--tg-app-label)" }}>
            Новая категория или подкатегория (например: Декор → Подсвечники)
          </p>
          <select
            value={neueKatEltern}
            onChange={e => setNeueKatEltern(e.target.value)}
            className="w-full min-w-0 px-2.5 py-2 text-sm"
            style={{ background: "var(--tg-app-surface)", border: "1px solid var(--tg-app-border)", color: "var(--tg-app-text)" }}
          >
            <option value="">— основная категория (верхний уровень) —</option>
            {topLevelNamen.map(name => (
              <option key={name} value={name}>Внутри «{name}»</option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              value={neueKat}
              onChange={e => setNeueKat(e.target.value)}
              placeholder={neueKatEltern ? `Подкатегория в «${neueKatEltern}»…` : "Название (напр. Декор)…"}
              className="flex-1 min-w-0 px-2.5 py-2 text-sm"
              style={{ background: "var(--tg-app-surface)", border: "1px solid var(--tg-app-border)", color: "var(--tg-app-text)" }}
            />
            <button type="button" disabled={pending || neueKat.trim().length < 2} onClick={katErstellen}
              className="shrink-0 px-3 py-2 text-sm disabled:opacity-45" style={primaryBtnStyle}>
              Создать
            </button>
          </div>
        </div>
      )}
      <select value={prod} onChange={e => setProd(e.target.value)} className="w-full min-w-0 px-2.5 py-2 text-sm" style={inputStyle}>
        <option value="">— товар (необязательно) —</option>
        {produkte.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
      </select>

      <select value={brand} onChange={e => setBrand(e.target.value)} className="w-full min-w-0 px-2.5 py-2 text-sm" style={inputStyle}>
        <option value="">— бренд (необязательно) —</option>
        {brands.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
      </select>

      {mode === "link" && (
        <div className="flex items-center gap-2">
          {cover ? (
            <div className="relative shrink-0" style={{ width: 56, height: 70 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cover} alt="" className="w-full h-full object-cover" style={{ borderRadius: 6, border: "1px solid var(--tg-app-border)" }} />
              <button type="button" onClick={() => setCover("")}
                className="absolute -top-1.5 -right-1.5 p-0.5" style={{ background: "#e8703a", borderRadius: 999 }} aria-label="Удалить обложку">
                <X className="w-3 h-3" style={{ color: "#0f1430" }} />
              </button>
            </div>
          ) : null}
          <button type="button" disabled={coverBusy} onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium disabled:opacity-50"
            style={{ ...inputStyle, letterSpacing: "normal" }}>
            {coverBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
            {cover ? "Заменить обложку" : "Обложка (необязательно)"}
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onCover} />
        </div>
      )}

      {flash && (
        <p className="text-sm" style={{ color: flash.t === "ok" ? "var(--tg-graphic-green, #2d7051)" : "var(--tg-admin-accent-text)" }}>
          {flash.t === "ok" ? <Check className="w-3 h-3 inline mr-1" /> : null}{flash.m}
        </p>
      )}

      <button type="button" disabled={pending || mediaBusy || (mode === "media" ? mediaFiles.length === 0 : embed.trim().length < 5)} onClick={create}
        className="w-full flex items-center justify-center gap-2 py-2.5 text-sm disabled:opacity-45"
        style={{ letterSpacing: "normal", ...primaryBtnStyle }}>
        {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
        {mode === "media" ? (mediaFiles.length > 1 ? `Опубликовать (${mediaFiles.length})` : "Опубликовать") : "Добавить в архив"}
      </button>
    </div>
  );
}
