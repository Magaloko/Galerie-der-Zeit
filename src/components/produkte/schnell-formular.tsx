"use client";

import { useState, useTransition, useRef, useMemo } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  Sparkles, X, Loader2, Wand2, Copy, Check, Image as ImageIcon, AlertCircle,
  Camera, RotateCcw, ArrowRight, ArrowLeft, ChevronDown, MapPin, Film, Star, FolderOpen, FileText,
} from "lucide-react";
import { Input }    from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select }   from "@/components/ui/select";
import { Button }   from "@/components/ui/button";
import { KategorieAttributeFelder } from "./kategorie-attribute-felder";
import { bildVerkleinern } from "@/lib/utils/bild-verkleinern";
import { useToast } from "@/components/ui/toast-provider";
import type { Kategorie } from "@/types/produkt";
import type { KategorieAttribut } from "@/lib/db/kategorie-attribute";

export interface SchnellInstagramPostOption {
  id: string;
  permalink: string;
  shortcode: string;
  typ: "p" | "reel" | "tv" | "story";
  titel: string | null;
  kategorie_name: string | null;
  produkt_id: string | null;
}

interface Props {
  kategorien: Kategorie[];
  /** Aufgelöste Kategorie-Attribute je kategorie_id (dynamische „Свойства"). */
  attributDefsByKat?: Record<number, KategorieAttribut[]>;
  /** Bereits in der Лента vorhandene Reels/Posts zur optionalen Verknüpfung. */
  instagramPosts?: SchnellInstagramPostOption[];
  /** Aktueller EUR/KZT-Wechselkurs aus sebo.wechselkurse für Live-Vorschau & Dual-Write. */
  eurToKzt?: number;
}

interface AiResult {
  name:                 string;
  kurzbeschreibung:     string;
  beschreibung:         string;
  preis_vorschlag?:     number | null;
  era:                  string | null;
  herkunft:             string | null;
  material:             string | null;
  zustand:              "sehr_gut" | "gut" | "akzeptabel" | "restauriert";
  tags:                 string[];
  seo_titel:            string;
  seo_beschreibung:     string;
  instagram_caption:    string;
  instagram_hashtags:   string[];
}

type AiTab = "card" | "instagram" | "seo";
type StandortChoice = "almaty" | "austria";

const ZUSTAND_LABEL: Record<string, string> = {
  sehr_gut: "Отличное", gut: "Хорошее", akzeptabel: "Приемлемое", restauriert: "Реставрировано",
};

const QUICK_NOTE_CHIPS: Array<{ label: string; keyword: string; snippet: string }> = [
  { label: "Серебро", keyword: "серебр", snippet: "Серебро, " },
  { label: "Шеффилд", keyword: "sheffield", snippet: "Посеребрение Sheffield, Англия. " },
  { label: "Фарфор", keyword: "фарфор", snippet: "Винтажный фарфор, ручная роспись. " },
  { label: "Хрусталь", keyword: "хрустал", snippet: "Хрусталь, ручная огранка. " },
  { label: "Клеймо", keyword: "клейм", snippet: "Есть оригинальное клеймо. " },
  { label: "Идеальное состояние", keyword: "идеальн", snippet: "Идеальное винтажное состояние без сколов. " },
];

const LOCATION_STORAGE_KEY = "gdt_quick_add_location";

function readStoredLocation(): StandortChoice {
  if (typeof window === "undefined") return "almaty";
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    if (raw === "austria" || raw === "almaty") return raw;
  } catch { /* ignore */ }
  return "almaty";
}

export function SchnellFormular({
  kategorien,
  attributDefsByKat = {},
  instagramPosts = [],
  eurToKzt = 502.74,
}: Props) {
  const router = useRouter();
  const toast = useToast();
  const pathname = usePathname();
  const base = pathname?.startsWith("/app") ? "/app" : "/admin";
  // Auf /app/produkte/schnell ist die untere App-Tab-Bar ausgeblendet -> volle Höhe für den 3-Step-Wizard!
  const stickyBottom = "0px";

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fotos,     setFotos]      = useState<File[]>([]);
  const [pdfFiles,  setPdfFiles]   = useState<File[]>([]);
  const [dragIdx,   setDragIdx]    = useState<number | null>(null);
  const [name,      setName]       = useState("");
  const [notizen,   setNotizen]    = useState("");
  const [einkauf,   setEinkauf]    = useState("");
  const [preis,     setPreis]      = useState("");
  const [waehrung,  setWaehrung]   = useState<"KZT" | "EUR">("KZT");
  const [kategorie, setKategorie]  = useState<string>(kategorien[0]?.id ? String(kategorien[0].id) : "");
  const [standort,  setStandort]   = useState<StandortChoice>(() => readStoredLocation());
  const [alreadySold, setAlreadySold] = useState(false);
  const [actualSoldPrice, setActualSoldPrice] = useState("");
  const [igUrl,     setIgUrl]      = useState("");
  const [igPostId,  setIgPostId]   = useState("");
  const [metaAttr,  setMetaAttr]   = useState<Record<string, unknown>>({});

  const [ai,        setAi]         = useState<AiResult | null>(null);
  const [aiTab,     setAiTab]      = useState<AiTab>("card");
  const [aiPending, startAi]       = useTransition();
  const [savePending, startSave]   = useTransition();
  const [error,     setError]      = useState<string | null>(null);
  const [progress,  setProgress]   = useState<string | null>(null);
  const [copied,    setCopied]     = useState(false);
  const [failed,    setFailed]     = useState<{ produktId: string; fotos: File[] } | null>(null);
  const [saved,     setSaved]      = useState(false);
  const [uploadCur, setUploadCur]  = useState(0);

  const fileInput   = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  const kategorieOptions = [
    { value: "", label: "— Без категории —" },
    ...kategorien.map(k => ({ value: String(k.id), label: k.name })),
  ];

  const igPostOptions = [
    { value: "", label: "— Не выбран —" },
    ...instagramPosts.map((p) => {
      const icon = p.typ === "reel" ? "🎬" : "📷";
      const title = p.titel?.trim() || p.shortcode;
      const kat = p.kategorie_name ? ` · ${p.kategorie_name}` : "";
      const linked = p.produkt_id ? " (привязан)" : "";
      return { value: p.id, label: `${icon} ${title}${kat}${linked}` };
    }),
  ];

  const aktiveAttribute = attributDefsByKat[Number(kategorie)] ?? [];

  // ───────── Live-Länge für KI-Sperre (serverseitig ≥ 10 Zeichen)
  const combinedNotes = [name.trim(), notizen.trim()].filter(Boolean).join("\n");
  const notesLen = combinedNotes.length;
  const aiReady = notesLen >= 10;

  // ───────── Live-Gewinnvorschau (EUR & KZT)
  const effectivePriceRaw = alreadySold && actualSoldPrice.trim() !== "" ? actualSoldPrice : preis;
  const financePreview = useMemo(() => {
    const ekEur = einkauf.trim() !== "" ? Number(einkauf.replace(",", ".")) : NaN;
    const sale = effectivePriceRaw.trim() !== "" ? Number(effectivePriceRaw.replace(",", ".")) : NaN;
    if (!Number.isFinite(ekEur) || ekEur < 0 || !Number.isFinite(sale) || sale <= 0) return null;
    const rate = eurToKzt > 0 ? eurToKzt : 502.74;
    const saleEur = waehrung === "EUR" ? sale : sale / rate;
    const profitEur = saleEur - ekEur;
    const profitKzt = profitEur * rate;
    const margin = saleEur > 0 ? (profitEur / saleEur) * 100 : 0;
    const roi = ekEur > 0 ? (profitEur / ekEur) * 100 : null;
    return { profitEur, profitKzt, margin, roi };
  }, [einkauf, effectivePriceRaw, waehrung, eurToKzt]);

  const handleStandortChange = (next: StandortChoice) => {
    setStandort(next);
    try {
      window.localStorage.setItem(LOCATION_STORAGE_KEY, next);
    } catch { /* ignore */ }
  };

  const appendNoteChip = (snippet: string) => {
    setNotizen((prev) => {
      const baseText = prev.trimEnd();
      return baseText ? `${baseText} ${snippet}` : snippet;
    });
  };

  // ───────── Fotos & Dateien (Bilder aus Galerie/Dateimanager + PDF-Präsentation)
  const addFotos = (files: FileList | null) => {
    if (!files) return;
    const all = [...files];
    const pickedPdfs: File[] = [];
    const validImgs: File[] = [];
    let dropped = 0;

    for (const f of all) {
      const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
      if (isPdf) {
        if (f.size <= 25 * 1024 * 1024) pickedPdfs.push(f);
        else dropped += 1;
        continue;
      }
      const okType = f.type === "" || f.type.startsWith("image/");
      const okExt  = /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(f.name);
      const okSize = f.size <= 20 * 1024 * 1024;
      if ((okType || okExt) && okSize) validImgs.push(f);
      else dropped += 1;
    }

    const platzFrei  = Math.max(0, 12 - fotos.length);
    const limitDrop  = Math.max(0, validImgs.length - platzFrei);
    const msgs: string[] = [];
    if (dropped > 0) msgs.push(`${dropped} (формат/размер)`);
    if (limitDrop > 0) msgs.push(`${limitDrop} (лимит 12 фото)`);
    if (msgs.length) setError(`Пропущено: ${msgs.join(", ")}`);
    if (validImgs.length > 0) setFotos(prev => [...prev, ...validImgs].slice(0, 12));
    if (pickedPdfs.length > 0) setPdfFiles(prev => [...prev, ...pickedPdfs].slice(0, 5));
  };

  const removePdf = (i: number) => setPdfFiles(prev => prev.filter((_, idx) => idx !== i));

  const removeFoto = (i: number) => setFotos(prev => prev.filter((_, idx) => idx !== i));

  const makeCoverFoto = (i: number) => {
    if (i <= 0) return;
    setFotos((prev) => {
      const next = [...prev];
      const [picked] = next.splice(i, 1);
      next.unshift(picked);
      return next;
    });
  };

  const reorderFoto = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0) return;
    setFotos((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  // ───────── KI-Extraktion (generiert Name, Preisvorschlag, Beschreibung, SEO & IG)
  const generieren = (stayOnStep = false) => {
    setError(null);
    if (!aiReady) {
      setError("Напишите короткое описание — минимум 10 символов");
      return;
    }
    const kat = kategorien.find(k => String(k.id) === kategorie)?.name;
    startAi(async () => {
      try {
        const r = await fetch("/api/ai/produkt-extraktor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            notizen:    combinedNotes,
            preis_hint: preis ? `${preis} ${waehrung}` : undefined,
            kategorie:  kat   || undefined,
          }),
        });
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "AI-Fehler");
        const generatedName = name.trim() || data.name || "";
        if (!name.trim() && data.name) {
          setName(data.name);
        }
        // Preisvorschlag automatisch übernehmen, falls Preis noch leer ist
        if (!preis.trim() && typeof data.preis_vorschlag === "number" && data.preis_vorschlag > 0) {
          if (waehrung === "EUR") {
            const rate = eurToKzt > 0 ? eurToKzt : 502.74;
            setPreis(String(Math.round(data.preis_vorschlag / rate)));
          } else {
            setPreis(String(data.preis_vorschlag));
          }
        }
        setAi({
          ...data,
          name: generatedName,
        });
        setAiTab("card");
        toast.success("ИИ сгенерировал название, цену и описание");
        if (!stayOnStep) {
          setTimeout(() => {
            document.getElementById("ai-result-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 60);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unbekannter Fehler");
      }
    });
  };

  // ───────── Speichern (Dual-Write Einkauf + Auto-Draft-Regel + Bereits-Verkauft-Modus)
  const canSaveManual = Boolean(effectivePriceRaw.trim()) && (name.trim().length >= 2 || notizen.trim().length >= 5);
  const willPublishLive = !alreadySold && fotos.length >= 1 && (standort === "almaty" || standort === "austria");

  const speichern = () => {
    setError(null);
    const fallbackName = name.trim() || notizen.slice(0, 80).split(/[.\n]/)[0].trim();
    if (!ai && fallbackName.length < 2) {
      setError("Укажите название товара");
      setStep(1);
      return;
    }
    const parsedSale = Number(effectivePriceRaw.replace(",", "."));
    if (!effectivePriceRaw.trim() || !Number.isFinite(parsedSale) || parsedSale < 0) {
      setError("Укажите корректную цену продажи");
      setStep(2);
      return;
    }

    const parsedEkEur = einkauf.trim() !== "" ? Number(einkauf.replace(",", ".")) : undefined;
    if (parsedEkEur !== undefined && (!Number.isFinite(parsedEkEur) || parsedEkEur < 0)) {
      setError("Некорректная цена закупки (€)");
      return;
    }

    const trimmedIg = igUrl.trim();
    let normalizedIgUrl: string | undefined;
    if (trimmedIg) {
      const candidate = /^https?:\/\//i.test(trimmedIg) ? trimmedIg : `https://${trimmedIg}`;
      try {
        const u = new URL(candidate);
        if (u.protocol !== "https:" && u.protocol !== "http:") {
          setError("Укажите корректную ссылку на Instagram (https://...)");
          return;
        }
        normalizedIgUrl = u.toString();
      } catch {
        setError("Укажите корректную ссылку на Instagram (https://...)");
        return;
      }
    }

    // Dual-Write Einkauf:
    //  - meta.einkauf = Original-EUR + Kurs-Snapshot (für Склад и финансы)
    //  - einkaufspreis = umgerechnet in Produktwährung (für Статистика & Readiness)
    const rate = eurToKzt > 0 ? eurToKzt : 502.74;
    const einkaufInProduktWaehrung = parsedEkEur !== undefined
      ? (waehrung === "EUR" ? parsedEkEur : Math.round(parsedEkEur * rate * 100) / 100)
      : undefined;
    const metaEinkauf = parsedEkEur !== undefined
      ? { wert: parsedEkEur, waehrung: "EUR" as const, kurs: rate }
      : undefined;

    // Priorität beim Speichern: explizites Feld > KI-Name > Fallback
    const finalName = name.trim() || ai?.name?.trim() || fallbackName || "Без названия";
    const data = ai
      ? { ...ai, name: finalName }
      : {
          name:             finalName,
          kurzbeschreibung: notizen.slice(0, 160),
          beschreibung:     notizen,
          era:              null,
          herkunft:         null,
          material:         null,
          zustand:          "gut" as const,
          tags:             [],
          seo_titel:        "",
          seo_beschreibung: notizen.slice(0, 140),
          instagram_caption:  "",
          instagram_hashtags: [],
        };

    startSave(async () => {
      try {
        setProgress(willPublishLive ? "Создаём товар …" : "Сохраняем как черновик …");

        const erstellenRes = await fetch("/api/produkte", {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name:             data.name,
            kurzbeschreibung: data.kurzbeschreibung,
            beschreibung:     data.beschreibung,
            einkaufspreis:    einkaufInProduktWaehrung,
            meta_einkauf:     metaEinkauf,
            preis:            parsedSale,
            waehrung,
            kategorie_id:     kategorie ? Number(kategorie) : undefined,
            versandstandort:  standort,
            zustand:          data.zustand,
            era:              data.era      ?? undefined,
            herkunft:         data.herkunft ?? undefined,
            material:         data.material ?? undefined,
            tags:             data.tags,
            seo_titel:        data.seo_titel        || undefined,
            seo_beschreibung: data.seo_beschreibung || undefined,
            lagerbestand:     alreadySold ? 0 : 1,
            aktiv:            willPublishLive,
            b2c_mode:         willPublishLive ? "visible" : "hidden",
            bereits_verkauft: alreadySold || undefined,
            instagram_urls:   normalizedIgUrl ? [normalizedIgUrl] : undefined,
            instagram_post_id: igPostId || undefined,
            meta_attribute:   Object.keys(metaAttr).length > 0 ? metaAttr : undefined,
          }),
        });
        const produkt = await erstellenRes.json();
        if (!erstellenRes.ok) throw new Error(produkt.error ?? "Не удалось создать товар");

        // Fotos sequenziell hochladen (Hauptbild-Logik + Reihenfolge)
        const fehlgeschlagen: File[] = [];
        for (let i = 0; i < fotos.length; i++) {
          setUploadCur(i + 1);
          setProgress(`Фото ${i + 1}/${fotos.length} …`);
          try {
            const datei = await bildVerkleinern(fotos[i]);
            const fd = new FormData();
            fd.append("datei", datei);
            fd.append("produkt_id", produkt.id);
            fd.append("alt_text", `${data.name} — Foto ${i + 1}`);
            const upRes = await fetch("/api/bilder", { method: "POST", body: fd });
            if (!upRes.ok) fehlgeschlagen.push(fotos[i]);
          } catch {
            fehlgeschlagen.push(fotos[i]);
          }
        }

        // Optional angehängte PDF-Präsentationen hochladen & verknüpfen
        for (let i = 0; i < pdfFiles.length; i++) {
          setProgress(`PDF ${i + 1}/${pdfFiles.length} …`);
          try {
            const pdfFd = new FormData();
            pdfFd.append("datei", pdfFiles[i]);
            const upRes = await fetch("/api/upload/media", { method: "POST", body: pdfFd });
            if (upRes.ok) {
              const upData = await upRes.json();
              await fetch("/api/produkt-dateien", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  produkt_id: produkt.id,
                  url: upData.url,
                  name: pdfFiles[i].name,
                  dateigroesse: upData.dateigroesse,
                }),
              });
            }
          } catch {
            // PDF-Upload-Fehler blockiert nicht die Produkterstellung
          }
        }

        if (fehlgeschlagen.length > 0) {
          setFailed({ produktId: produkt.id, fotos: fehlgeschlagen });
          setProgress(null);
          return;
        }

        setSaved(true);
        if (alreadySold) {
          toast.success("Проданный товар добавлен в «Склад и финансы»");
        } else if (!willPublishLive) {
          toast.info("Сохранено как черновик — добавьте фото для публикации");
        } else {
          toast.success("Товар опубликован");
        }
        setProgress("Готово — переходим к товару …");
        router.push(`${base}/produkte/${produkt.id}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Не удалось сохранить");
        setProgress(null);
      }
    });
  };

  const retryFotos = () => {
    if (!failed) return;
    setError(null);
    startSave(async () => {
      const nochOffen: File[] = [];
      for (let i = 0; i < failed.fotos.length; i++) {
        setUploadCur(i + 1);
        setProgress(`Повтор фото ${i + 1}/${failed.fotos.length} …`);
        try {
          const datei = await bildVerkleinern(failed.fotos[i]);
          const fd = new FormData();
          fd.append("datei", datei);
          fd.append("produkt_id", failed.produktId);
          fd.append("alt_text", "Foto");
          const r = await fetch("/api/bilder", { method: "POST", body: fd });
          if (!r.ok) nochOffen.push(failed.fotos[i]);
        } catch {
          nochOffen.push(failed.fotos[i]);
        }
      }
      if (nochOffen.length > 0) {
        setFailed({ produktId: failed.produktId, fotos: nochOffen });
        setProgress(null);
      } else {
        setFailed(null);
        setSaved(true);
        router.push(`${base}/produkte/${failed.produktId}`);
      }
    });
  };

  const copyIg = async () => {
    if (!ai) return;
    const text = `${ai.instagram_caption}\n\n${ai.instagram_hashtags.join(" ")}`;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-4 pb-24">
      {/* ─── Mobile 3-Step Wizard Header + Progress-Bar (nur <md) ─────── */}
      <div className="md:hidden space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <Link
            href={`${base}/produkte`}
            className="inline-flex items-center gap-1 text-xs font-medium min-h-[36px] pr-2"
            style={{ color: "var(--color-ink-soft)" }}
          >
            <ArrowLeft className="w-4 h-4" />
            Товары
          </Link>

          <span className="text-xs font-semibold" style={{ color: "var(--color-ink)" }}>
            {ai ? "Карточка ИИ" : `Шаг ${step} из 3`}
          </span>

          <button
            type="button"
            onClick={speichern}
            disabled={savePending || saved || !canSaveManual}
            className="text-xs font-medium min-h-[36px] pl-2 transition-opacity disabled:opacity-40"
            style={{ color: "var(--color-coral)" }}
          >
            Сохранить черновик
          </button>
        </div>

        {/* 3 dünne Progress-Balken (antippbar zum Wechseln) */}
        <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Шаги добавления товара">
          {(
            [
              { n: 1 as const, label: "Фото и суть" },
              { n: 2 as const, label: "Финансы" },
              { n: 3 as const, label: "ИИ и соцсети" },
            ]
          ).map((s) => {
            const activeOrDone = ai ? true : step >= s.n;
            return (
              <button
                key={s.n}
                type="button"
                role="tab"
                aria-selected={!ai && step === s.n}
                aria-label={`Шаг ${s.n}: ${s.label}`}
                onClick={() => { setError(null); setStep(s.n); }}
                className="py-1 text-left group"
              >
                <div
                  className="h-1.5 w-full rounded-full transition-colors"
                  style={{
                    background: activeOrDone ? "var(--color-coral)" : "var(--color-line)",
                    opacity: !ai && step === s.n ? 1 : activeOrDone ? 0.65 : 0.7,
                  }}
                />
                <span
                  className="block mt-1 text-[10px] font-medium truncate"
                  style={{ color: !ai && step === s.n ? "var(--color-ink)" : "var(--color-ink-mute)" }}
                >
                  {s.n}. {s.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── Fehlerbanner ──────────────────────────────────────────────── */}
      {error && (
        <div
          className="flex items-start gap-2.5 px-4 py-3"
          style={{
            borderRadius: "var(--radius-app)",
            background: "color-mix(in srgb, var(--color-vintage-burgundy) 10%, transparent)",
            border: "1px solid color-mix(in srgb, var(--color-vintage-burgundy) 30%, transparent)",
          }}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--color-vintage-burgundy)" }} />
          <p className="text-sm font-sans" style={{ color: "var(--color-vintage-burgundy)" }}>{error}</p>
        </div>
      )}

      {/* ─── Fehlgeschlagene Fotos Retry ───────────────────────────────── */}
      {failed && (
        <div
          className="flex items-start gap-3 px-4 py-3.5"
          style={{
            borderRadius: "var(--radius-app)",
            background: "color-mix(in srgb, var(--color-coral) 10%, transparent)",
            border: "1px solid color-mix(in srgb, var(--color-coral) 35%, transparent)",
          }}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--color-coral)" }} />
          <div className="flex-1 min-w-0 space-y-2">
            <p className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>
              Товар создан, но <strong>{failed.fotos.length}</strong> фото не загрузилось.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={retryFotos} loading={savePending} icon={<RotateCcw className="w-3.5 h-3.5" />}>
                Повторить
              </Button>
              <Button
                type="button"
                variant="step-secondary"
                onClick={() => { const id = failed.produktId; setFailed(null); setSaved(true); router.push(`${base}/produkte/${id}`); }}
                disabled={savePending}
                iconRight={<ArrowRight className="w-4 h-4" />}
              >
                К товару
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─── ШАГ 1: Визуал и суть (Фото + Название + Категория) ─────────── */}
      <div className={`space-y-4 ${!ai && step === 1 ? "block" : "hidden md:block"}`}>
        <section
          className="p-4 md:p-5 space-y-4"
          style={{
            borderRadius: "var(--radius-app)",
            background: "var(--color-app-surface)",
            border: "1px solid var(--color-line)",
          }}
        >
          {/* Фотографии */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif text-base" style={{ color: "var(--color-ink)" }}>Фотографии</h2>
              <span className="text-xs font-sans" style={{ color: "var(--color-ink-mute)" }}>
                {fotos.length}/12 {fotos.length === 0 ? "· без фото = черновик" : "· 1-е = Обложка"}
              </span>
            </div>

            {/* Native File Inputs (per <label htmlFor> gebunden -> 100% zuverlässig auf Android/iOS/WebView) */}
            <input
              id="schnell-camera-input"
              ref={cameraInput}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => { addFotos(e.target.files); if (cameraInput.current) cameraInput.current.value = ""; }}
            />
            <input
              id="schnell-gallery-input"
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => { addFotos(e.target.files); if (fileInput.current) fileInput.current.value = ""; }}
            />
            {/* Kein accept-Filter -> öffnet auf Android/iOS den Dateimanager (Bilder als Datei + PDFs) */}
            <input
              id="schnell-files-input"
              type="file"
              multiple
              className="sr-only"
              onChange={(e) => { addFotos(e.target.files); e.target.value = ""; }}
            />
            <input
              id="schnell-pdf-input"
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="sr-only"
              onChange={(e) => { addFotos(e.target.files); e.target.value = ""; }}
            />

            {/* Große Upload-Zone wenn noch keine Fotos, sonst kompakte Aktions-Buttons + Grid */}
            {fotos.length === 0 ? (
              <div className="grid grid-cols-3 gap-2">
                <label
                  htmlFor="schnell-camera-input"
                  className="h-24 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-85 px-1 text-center"
                  style={{
                    borderRadius: "var(--radius-app)",
                    background: "color-mix(in srgb, var(--color-coral) 10%, var(--color-paper-warm))",
                    border: "1.5px dashed color-mix(in srgb, var(--color-coral) 55%, var(--color-line))",
                    color: "var(--color-coral)",
                  }}
                >
                  <Camera className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">Камера</span>
                </label>
                <label
                  htmlFor="schnell-gallery-input"
                  className="h-24 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-85 px-1 text-center"
                  style={{
                    borderRadius: "var(--radius-app)",
                    background: "var(--color-paper-warm)",
                    border: "1.5px dashed var(--color-line)",
                    color: "var(--color-ink-soft)",
                  }}
                >
                  <ImageIcon className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">Галерея</span>
                </label>
                <label
                  htmlFor="schnell-files-input"
                  className="h-24 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-85 px-1 text-center"
                  style={{
                    borderRadius: "var(--radius-app)",
                    background: "var(--color-paper-warm)",
                    border: "1.5px dashed var(--color-line)",
                    color: "var(--color-ink-soft)",
                  }}
                >
                  <FolderOpen className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">Из файлов</span>
                </label>
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {fotos.map((f, i) => (
                  <div
                    key={`${f.name}-${f.size}-${i}`}
                    draggable
                    onDragStart={() => setDragIdx(i)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null) reorderFoto(dragIdx, i);
                      setDragIdx(null);
                    }}
                    className="relative aspect-square overflow-hidden cursor-grab active:cursor-grabbing"
                    style={{
                      borderRadius: "var(--radius-app)",
                      background: "var(--color-bone)",
                      border: i === 0 ? "2px solid var(--color-coral)" : "1px solid var(--color-line)",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={URL.createObjectURL(f)} alt="" className="w-full h-full object-cover" />
                    {i === 0 ? (
                      <span
                        className="absolute bottom-1 left-1 px-1.5 py-0.5 text-[9px] font-semibold uppercase"
                        style={{
                          background: "var(--color-coral)",
                          color: "#fff",
                          borderRadius: 4,
                        }}
                      >
                        Обложка
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => makeCoverFoto(i)}
                        aria-label="Сделать обложкой"
                        title="Сделать обложкой"
                        className="absolute bottom-1 left-1 w-6 h-6 flex items-center justify-center rounded-full"
                        style={{ background: "color-mix(in srgb, var(--color-ink) 68%, transparent)", color: "#fff" }}
                      >
                        <Star className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeFoto(i)}
                      aria-label="Удалить фото"
                      className="absolute top-1 right-1 w-6 h-6 flex items-center justify-center rounded-full"
                      style={{ background: "color-mix(in srgb, var(--color-ink) 70%, transparent)", color: "#fff" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {fotos.length < 12 && (
                  <>
                    <label
                      htmlFor="schnell-camera-input"
                      className="aspect-square flex flex-col items-center justify-center gap-1 cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-app)",
                        background: "color-mix(in srgb, var(--color-coral) 10%, var(--color-paper-warm))",
                        border: "1px dashed color-mix(in srgb, var(--color-coral) 50%, var(--color-line))",
                        color: "var(--color-coral)",
                      }}
                    >
                      <Camera className="w-4 h-4" />
                      <span className="text-[10px] font-medium">Камера</span>
                    </label>
                    <label
                      htmlFor="schnell-gallery-input"
                      className="aspect-square flex flex-col items-center justify-center gap-1 cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-app)",
                        background: "var(--color-paper-warm)",
                        border: "1px dashed var(--color-line)",
                        color: "var(--color-ink-soft)",
                      }}
                    >
                      <ImageIcon className="w-4 h-4" />
                      <span className="text-[10px] font-medium">Галерея</span>
                    </label>
                    <label
                      htmlFor="schnell-files-input"
                      className="aspect-square flex flex-col items-center justify-center gap-1 cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-app)",
                        background: "var(--color-paper-warm)",
                        border: "1px dashed var(--color-line)",
                        color: "var(--color-ink-soft)",
                      }}
                    >
                      <FolderOpen className="w-4 h-4" />
                      <span className="text-[10px] font-medium">Файлы</span>
                    </label>
                  </>
                )}
              </div>
            )}

            {/* Optionale PDF-Präsentation direkt anhängen */}
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <label
                htmlFor="schnell-pdf-input"
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 text-xs font-medium cursor-pointer border transition-colors hover:opacity-85"
                style={{
                  borderRadius: 999,
                  background: "var(--color-paper-warm)",
                  borderColor: "var(--color-line)",
                  color: "var(--color-ink-soft)",
                }}
              >
                <FileText className="w-3.5 h-3.5" style={{ color: "var(--color-coral)" }} />
                + PDF-презентация
              </label>
              {pdfFiles.map((pf, idx) => (
                <span
                  key={`${pf.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs max-w-full"
                  style={{
                    borderRadius: 999,
                    background: "color-mix(in srgb, var(--color-vintage-sage) 15%, var(--color-app-surface))",
                    border: "1px solid color-mix(in srgb, var(--color-vintage-sage) 40%, var(--color-line))",
                    color: "var(--color-vintage-forest)",
                  }}
                >
                  <FileText className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[160px]">{pf.name}</span>
                  <button
                    type="button"
                    onClick={() => removePdf(idx)}
                    aria-label="Удалить PDF"
                    className="p-0.5 hover:opacity-70"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Короткое описание → ИИ сразу сгенерирует название, цену и описание */}
          <div
            className="p-3.5 space-y-2.5"
            style={{
              borderRadius: "var(--radius-app)",
              background: "var(--color-paper-warm)",
              border: "1px solid var(--color-line)",
            }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="schnell-short-notes"
                className="text-[11px] uppercase font-medium flex items-center gap-1"
                style={{ letterSpacing: "0.14em", color: "var(--color-ink-mute)" }}
              >
                <Sparkles className="w-3 h-3" style={{ color: "var(--color-coral)" }} />
                Короткое описание для ИИ
              </label>
              <span
                className="text-[11px] font-mono"
                style={{ color: aiReady ? "var(--color-vintage-sage)" : "var(--color-ink-mute)" }}
              >
                {aiReady ? "✓ Готово" : `${notesLen}/10`}
              </span>
            </div>
            <Textarea
              id="schnell-short-notes"
              tone="app"
              value={notizen}
              onChange={(e) => setNotizen(e.target.value)}
              placeholder="Напишите пару слов (напр. серебряная сахарница Sheffield 1920-е, клеймо, отличное состояние) — ИИ сам создаст название, цену и описание"
              rows={2}
            />
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
            >
              {QUICK_NOTE_CHIPS.map((c) => {
                const isActive = notizen.toLowerCase().includes(c.keyword);
                return (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => appendNoteChip(c.snippet)}
                    className="shrink-0 min-h-[30px] px-2.5 text-[11px] font-sans font-medium transition-colors"
                    style={{
                      borderRadius: 999,
                      background: isActive
                        ? "color-mix(in srgb, var(--color-vintage-sage) 18%, var(--color-app-surface))"
                        : "var(--color-app-surface)",
                      border: isActive
                        ? "1px solid var(--color-vintage-sage)"
                        : "1px solid var(--color-line)",
                      color: isActive ? "var(--color-vintage-forest)" : "var(--color-ink-soft)",
                    }}
                  >
                    {isActive ? "✓ " : "+ "}{c.label}
                  </button>
                );
              })}
            </div>
            <Button
              type="button"
              onClick={() => generieren(false)}
              loading={aiPending}
              disabled={saved || !aiReady}
              icon={<Wand2 className="w-4 h-4" />}
              className="w-full"
            >
              Сгенерировать название, цену и описание
            </Button>
          </div>

          {/* Название товара (крупный шрифт — заполняется ИИ или вручную) */}
          <div>
            <label
              htmlFor="schnell-name"
              className="block text-[11px] uppercase font-medium mb-1.5"
              style={{ letterSpacing: "0.14em", color: "var(--color-ink-mute)" }}
            >
              Название товара
            </label>
            <input
              id="schnell-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Сгенерируется ИИ или введите вручную"
              className="field-input w-full h-12 text-base font-medium"
            />
          </div>

          {/* Категория — горизонтальный ряд быстрых чипсов */}
          <div className="space-y-2">
            <p
              className="text-[11px] uppercase font-medium"
              style={{ letterSpacing: "0.14em", color: "var(--color-ink-mute)" }}
            >
              Категория
            </p>
            <div
              className="flex items-center gap-2 overflow-x-auto pb-1"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
            >
              {kategorien.map((k) => {
                const active = kategorie === String(k.id);
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => { setKategorie(String(k.id)); setMetaAttr({}); }}
                    aria-pressed={active}
                    className="shrink-0 min-h-[38px] px-3.5 text-xs font-medium transition-colors"
                    style={{
                      borderRadius: 999,
                      background: active ? "var(--color-ink)" : "var(--color-paper-warm)",
                      color: active ? "var(--color-paper)" : "var(--color-ink-soft)",
                      border: active ? "1px solid var(--color-ink)" : "1px solid var(--color-line)",
                    }}
                  >
                    {k.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Kategorie-spezifische Attribute (falls vorhanden) */}
          {aktiveAttribute.length > 0 && (
            <div className="pt-3 space-y-3" style={{ borderTop: "1px solid var(--color-line)" }}>
              <p className="text-[11px] font-sans uppercase tracking-widest" style={{ color: "var(--color-ink-mute)" }}>
                Свойства
              </p>
              <KategorieAttributeFelder
                key={kategorie}
                attribute={aktiveAttribute}
                onChange={setMetaAttr}
                tone="app"
              />
            </div>
          )}
        </section>
      </div>

      {/* ─── ШАГ 2: Деньги и логистика (Локация + Финансы + Продан) ────── */}
      <div className={`space-y-4 ${!ai && step === 2 ? "block" : "hidden md:block"}`}>
        <section
          className="p-4 md:p-5 space-y-4"
          style={{
            borderRadius: "var(--radius-app)",
            background: "var(--color-app-surface)",
            border: "1px solid var(--color-line)",
          }}
        >
          {/* Локация — крупные карточки-переключатели на всю ширину */}
          <div className="space-y-2">
            <p className="text-[11px] uppercase font-medium flex items-center gap-1" style={{ letterSpacing: "0.14em", color: "var(--color-ink-mute)" }}>
              <MapPin className="w-3 h-3" /> Локация *
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: "almaty" as const, flag: "🇰🇿", label: "В Алматы", sub: "Склад / шоурум" },
                  { id: "austria" as const, flag: "🇦🇹", label: "Из Австрии", sub: "Доставка из Вены" },
                ]
              ).map((loc) => {
                const active = standort === loc.id;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => handleStandortChange(loc.id)}
                    aria-pressed={active}
                    className="p-3 text-left transition-colors flex flex-col gap-0.5"
                    style={{
                      borderRadius: "var(--radius-app)",
                      background: active ? "var(--color-ink)" : "var(--color-paper-warm)",
                      color: active ? "var(--color-paper)" : "var(--color-ink)",
                      border: active ? "1.5px solid var(--color-ink)" : "1px solid var(--color-line)",
                    }}
                  >
                    <span className="text-sm font-semibold">
                      {loc.flag} {loc.label}
                    </span>
                    <span
                      className="text-[11px]"
                      style={{ color: active ? "color-mix(in srgb, var(--color-paper) 75%, transparent)" : "var(--color-ink-mute)" }}
                    >
                      {loc.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Финансовый блок (карточка с лёгким тёплым фоном) */}
          <div
            className="p-3.5 space-y-3"
            style={{
              borderRadius: "var(--radius-app)",
              background: "var(--color-paper-warm)",
              border: "1px solid var(--color-line)",
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase font-medium mb-1.5" style={{ letterSpacing: "0.14em", color: "var(--color-ink-mute)" }}>
                  Закупка (€)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={einkauf}
                  onChange={(e) => setEinkauf(e.target.value)}
                  placeholder="0"
                  className="field-input w-full h-12 text-base font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] uppercase font-medium" style={{ letterSpacing: "0.14em", color: "var(--color-ink-mute)" }}>
                    Цена *
                  </label>
                  <div
                    className="inline-flex p-0.5 text-[11px]"
                    style={{ background: "var(--color-app-surface)", borderRadius: 999, border: "1px solid var(--color-line)" }}
                  >
                    {(["KZT", "EUR"] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setWaehrung(c)}
                        className="px-2.5 py-0.5 font-semibold transition-colors"
                        style={{
                          borderRadius: 999,
                          background: waehrung === c ? "var(--color-ink)" : "transparent",
                          color: waehrung === c ? "var(--color-paper)" : "var(--color-ink-mute)",
                        }}
                      >
                        {c === "KZT" ? "₸" : "€"}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  step={waehrung === "KZT" ? "1" : "0.01"}
                  min="0"
                  required
                  value={preis}
                  onChange={(e) => setPreis(e.target.value)}
                  placeholder={waehrung === "KZT" ? "35000" : "120"}
                  className="field-input w-full h-12 text-base font-mono font-semibold"
                />
              </div>
            </div>

            {/* Умная подсказка в реальном времени */}
            {financePreview ? (
              <div
                className="px-3 py-2 text-xs font-sans flex items-center justify-between flex-wrap gap-1.5"
                style={{
                  borderRadius: "var(--radius-app)",
                  background: financePreview.profitEur > 0
                    ? "color-mix(in srgb, var(--color-vintage-sage) 16%, var(--color-app-surface))"
                    : "color-mix(in srgb, var(--color-vintage-burgundy) 10%, var(--color-app-surface))",
                  border: `1px solid ${
                    financePreview.profitEur > 0
                      ? "color-mix(in srgb, var(--color-vintage-sage) 40%, transparent)"
                      : "color-mix(in srgb, var(--color-vintage-burgundy) 30%, transparent)"
                  }`,
                  color: financePreview.profitEur > 0 ? "var(--color-vintage-forest)" : "var(--color-vintage-burgundy)",
                }}
              >
                <span className="font-medium">
                  Ожидаемая прибыль:{" "}
                  <strong>
                    ~{Math.round(financePreview.profitKzt).toLocaleString("ru-RU")} ₸
                  </strong>{" "}
                  ({financePreview.profitEur >= 0 ? "+" : ""}{financePreview.profitEur.toFixed(1)} €)
                </span>
                <span className="font-semibold">
                  {financePreview.roi !== null
                    ? `${financePreview.roi >= 0 ? "+" : ""}${Math.round(financePreview.roi)}% ROI`
                    : `Маржа ${Math.round(financePreview.margin)}%`}
                </span>
              </div>
            ) : (
              <p className="text-[11px]" style={{ color: "var(--color-ink-mute)" }}>
                Укажите закупку и цену — прибыль и ROI посчитаются автоматически (1 € = {eurToKzt} ₸).
              </p>
            )}
          </div>

          {/* Статус «Товар уже продан» — аккуратный свитч */}
          <div
            className="p-3.5 space-y-3"
            style={{
              borderRadius: "var(--radius-app)",
              background: alreadySold
                ? "color-mix(in srgb, var(--color-vintage-sage) 12%, transparent)"
                : "var(--color-paper-warm)",
              border: `1px solid ${
                alreadySold
                  ? "color-mix(in srgb, var(--color-vintage-sage) 40%, var(--color-line))"
                  : "var(--color-line)"
              }`,
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold" style={{ color: "var(--color-ink)" }}>
                  Товар уже продан
                </p>
                <p className="text-[11px]" style={{ color: "var(--color-ink-mute)" }}>
                  Для учёта прибыли и ROI в «Склад и финансы» (скрыт с витрины)
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={alreadySold}
                aria-label="Товар уже продан"
                onClick={() => setAlreadySold((v) => !v)}
                className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors"
                style={{
                  background: alreadySold ? "var(--color-vintage-sage)" : "var(--color-line)",
                }}
              >
                <span
                  className="inline-block h-5 w-5 rounded-full transition-transform"
                  style={{
                    background: "var(--color-app-surface)",
                    transform: alreadySold ? "translateX(24px)" : "translateX(4px)",
                  }}
                />
              </button>
            </div>

            {alreadySold && (
              <div className="pt-2" style={{ borderTop: "1px solid var(--color-line)" }}>
                <label className="block text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.14em", color: "var(--color-ink-mute)" }}>
                  Фактическая цена продажи ({waehrung === "KZT" ? "₸" : "€"}, опционально)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step={waehrung === "KZT" ? "1" : "0.01"}
                  min="0"
                  value={actualSoldPrice}
                  onChange={(e) => setActualSoldPrice(e.target.value)}
                  placeholder={`Если отличалась от ${preis || "витринной"}`}
                  className="field-input w-full h-11 font-mono text-sm"
                />
              </div>
            )}
          </div>
        </section>
      </div>

      {/* ─── ШАГ 3: Контекст для ИИ и соцсети ──────────────────────────── */}
      <div className={`space-y-4 ${!ai && step === 3 ? "block" : "hidden md:block"}`}>
        <section
          className="p-4 md:p-5 space-y-4"
          style={{
            borderRadius: "var(--radius-app)",
            background: "var(--color-app-surface)",
            border: "1px solid var(--color-line)",
          }}
        >
          {/* Notizen + Live-Zähler X/20 + smarte aktive Chips */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <label className="text-[11px] uppercase font-medium" style={{ letterSpacing: "0.14em", color: "var(--color-ink-mute)" }}>
                Заметки для ИИ
              </label>
              <span
                className="text-xs font-mono font-medium"
                style={{ color: aiReady ? "var(--color-vintage-sage)" : "var(--color-ink-mute)" }}
              >
                {aiReady ? `✓ Готово (${notesLen})` : `${notesLen}/10 мин.`}
              </span>
            </div>
            <Textarea
              tone="app"
              value={notizen}
              onChange={(e) => setNotizen(e.target.value)}
              placeholder="Эпоха, клеймо, материал, размеры, нюансы состояния…"
              rows={4}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_NOTE_CHIPS.map((c) => {
                const isActive = notizen.toLowerCase().includes(c.keyword);
                return (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => appendNoteChip(c.snippet)}
                    className="min-h-[34px] px-3 text-xs font-sans font-medium transition-colors"
                    style={{
                      borderRadius: 999,
                      background: isActive
                        ? "color-mix(in srgb, var(--color-vintage-sage) 18%, var(--color-app-surface))"
                        : "var(--color-paper-warm)",
                      border: isActive
                        ? "1px solid var(--color-vintage-sage)"
                        : "1px solid var(--color-line)",
                      color: isActive ? "var(--color-vintage-forest)" : "var(--color-ink-soft)",
                    }}
                  >
                    {isActive ? "✓ " : "+ "}{c.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Компактный аккордеон: Instagram Reel / Post */}
          <details
            className="pt-3 group"
            style={{ borderTop: "1px solid var(--color-line)" }}
            open={Boolean(igUrl || igPostId)}
          >
            <summary
              className="cursor-pointer list-none flex items-center justify-between py-1 text-xs font-medium select-none"
              style={{ color: "var(--color-ink-soft)" }}
            >
              <span className="inline-flex items-center gap-2">
                <Film className="w-4 h-4" style={{ color: "var(--color-coral)" }} />
                Привязать Reel или пост
                {(igUrl || igPostId) && (
                  <span
                    className="px-1.5 py-0.5 text-[10px]"
                    style={{
                      borderRadius: 999,
                      background: "color-mix(in srgb, var(--color-vintage-sage) 18%, transparent)",
                      color: "var(--color-vintage-forest)",
                    }}
                  >
                    привязан
                  </span>
                )}
              </span>
              <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" style={{ color: "var(--color-ink-mute)" }} />
            </summary>

            <div className={`grid grid-cols-1 ${instagramPosts.length > 0 ? "md:grid-cols-2" : ""} gap-3 pt-3`}>
              {instagramPosts.length > 0 && (
                <Select
                  tone="app"
                  label="Из добавленных в ленту"
                  options={igPostOptions}
                  value={igPostId}
                  onChange={(e) => {
                    const id = (e.target as HTMLSelectElement).value;
                    setIgPostId(id);
                    const found = instagramPosts.find((p) => p.id === id);
                    if (found) {
                      setIgUrl(found.permalink);
                      if (!name.trim() && found.titel?.trim()) {
                        setName(found.titel.trim());
                      }
                    }
                  }}
                />
              )}
              <Input
                tone="app"
                label="Ссылка на Reel / пост"
                type="url"
                value={igUrl}
                onChange={(e) => {
                  setIgUrl(e.target.value);
                  if (igPostId) setIgPostId("");
                }}
                placeholder="https://www.instagram.com/reel/..."
              />
            </div>
          </details>
        </section>
      </div>

      {/* ─── Block C: KI-Ladezustand ───────────────────────────────────── */}
      {aiPending && (
        <div
          className="flex items-center justify-center gap-3 p-8"
          style={{
            borderRadius: "var(--radius-app)",
            background: "var(--color-app-surface)",
            border: "1px solid var(--color-line)",
            color: "var(--color-ink-mute)",
          }}
        >
          <Loader2 className="w-5 h-5 animate-spin" style={{ color: "var(--color-coral)" }} />
          <span className="text-sm font-sans">ИИ генерирует описание (5–15 сек) …</span>
        </div>
      )}

      {/* ─── Block D: KI-Ergebnis in 3 kompakten Tabs ─────────────────── */}
      {ai && (
        <section
          id="ai-result-card"
          className="p-4 md:p-6 space-y-4"
          style={{
            borderRadius: "var(--radius-app)",
            background: "var(--color-app-surface)",
            border: "1px solid color-mix(in srgb, var(--color-coral) 40%, var(--color-line))",
          }}
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-serif text-base flex items-center gap-1.5" style={{ color: "var(--color-ink)" }}>
              <Sparkles className="w-4 h-4" style={{ color: "var(--color-coral)" }} />
              Результат ИИ
            </h2>
            <div
              className="inline-flex p-0.5 text-xs"
              style={{
                background: "var(--color-paper-warm)",
                border: "1px solid var(--color-line)",
                borderRadius: 999,
              }}
            >
              {(
                [
                  { id: "card" as const, label: "Карточка" },
                  { id: "instagram" as const, label: "Instagram" },
                  { id: "seo" as const, label: "SEO" },
                ]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAiTab(t.id)}
                  className="px-3 py-1 font-medium transition-colors"
                  style={{
                    borderRadius: 999,
                    background: aiTab === t.id ? "var(--color-app-surface)" : "transparent",
                    color: aiTab === t.id ? "var(--color-ink)" : "var(--color-ink-mute)",
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {aiTab === "card" && (
            <div className="space-y-3">
              <Input
                tone="app"
                label="Название"
                value={name.trim() ? name : ai.name}
                onChange={(e) => {
                  setName(e.target.value);
                  setAi({ ...ai, name: e.target.value });
                }}
              />
              <Textarea
                tone="app"
                label="Краткое описание"
                value={ai.kurzbeschreibung}
                rows={2}
                onChange={(e) => setAi({ ...ai, kurzbeschreibung: e.target.value })}
              />
              <Textarea
                tone="app"
                label="Подробное описание"
                value={ai.beschreibung}
                rows={4}
                onChange={(e) => setAi({ ...ai, beschreibung: e.target.value })}
              />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Input tone="app" label="Эпоха" value={ai.era ?? ""}
                       onChange={(e) => setAi({ ...ai, era: e.target.value })} />
                <Input tone="app" label="Происхождение" value={ai.herkunft ?? ""}
                       onChange={(e) => setAi({ ...ai, herkunft: e.target.value })} />
                <Input tone="app" label="Материал" value={ai.material ?? ""}
                       onChange={(e) => setAi({ ...ai, material: e.target.value })} />
                <Select tone="app" label="Состояние" value={ai.zustand}
                        options={Object.entries(ZUSTAND_LABEL).map(([v, l]) => ({ value: v, label: l }))}
                        onChange={(e) => setAi({ ...ai, zustand: (e.target as HTMLSelectElement).value as AiResult["zustand"] })} />
              </div>
            </div>
          )}

          {aiTab === "instagram" && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={copyIg}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs uppercase font-medium tracking-wider"
                  style={{
                    borderRadius: "var(--radius-app)",
                    border: `1px solid ${copied ? "var(--color-vintage-sage)" : "var(--color-line)"}`,
                    color: copied ? "var(--color-vintage-sage)" : "var(--color-ink-soft)",
                  }}
                >
                  {copied ? <><Check className="w-3.5 h-3.5" /> Скопировано</> : <><Copy className="w-3.5 h-3.5" /> Копировать пост</>}
                </button>
              </div>
              <Textarea
                tone="app"
                label="Caption"
                value={ai.instagram_caption}
                rows={5}
                onChange={(e) => setAi({ ...ai, instagram_caption: e.target.value })}
              />
              <Textarea
                tone="app"
                label="Hashtags"
                value={ai.instagram_hashtags.join(" ")}
                rows={2}
                onChange={(e) => setAi({ ...ai, instagram_hashtags: e.target.value.split(/\s+/).filter(Boolean) })}
              />
            </div>
          )}

          {aiTab === "seo" && (
            <div className="space-y-3">
              <Input
                tone="app"
                label="Теги (через запятую)"
                value={ai.tags.join(", ")}
                onChange={(e) => setAi({ ...ai, tags: e.target.value.split(",").map(t => t.trim()).filter(Boolean) })}
              />
              <Input
                tone="app"
                label="SEO-заголовок"
                value={ai.seo_titel}
                maxLength={70}
                onChange={(e) => setAi({ ...ai, seo_titel: e.target.value })}
              />
              <Textarea
                tone="app"
                label="SEO-описание"
                value={ai.seo_beschreibung}
                maxLength={160}
                rows={2}
                onChange={(e) => setAi({ ...ai, seo_beschreibung: e.target.value })}
              />
            </div>
          )}
        </section>
      )}

      {/* ─── Sticky Bottom Action Bar (Wizard auf Mobile, 2-Button auf Desktop) ─ */}
      <div
        className="sticky z-20 -mx-4 md:mx-0 px-4 py-3"
        style={{
          bottom: stickyBottom,
          paddingBottom: "max(12px, env(safe-area-inset-bottom, 0px))",
          background: "color-mix(in srgb, var(--color-app-surface) 95%, transparent)",
          backdropFilter: "blur(10px)",
          borderTop: "1px solid var(--color-line)",
        }}
      >
        {savePending ? (
          <UploadProgress cur={uploadCur} total={fotos.length} label={progress} />
        ) : !ai ? (
          <>
            {/* Mobile Wizard Navigation (<md) */}
            <div className="md:hidden">
              {step === 1 && (
                <Button
                  type="button"
                  onClick={() => { setError(null); setStep(2); }}
                  iconRight={<ArrowRight className="w-4 h-4" />}
                  className="w-full"
                >
                  Далее: Финансы и статус
                </Button>
              )}
              {step === 2 && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="step-secondary"
                    onClick={() => { setError(null); setStep(1); }}
                    icon={<ArrowLeft className="w-4 h-4" />}
                    className="shrink-0"
                  >
                    Назад
                  </Button>
                  <Button
                    type="button"
                    onClick={() => { setError(null); setStep(3); }}
                    iconRight={<ArrowRight className="w-4 h-4" />}
                    className="flex-1"
                  >
                    Далее: Детали для ИИ
                  </Button>
                </div>
              )}
              {step === 3 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => { setError(null); setStep(2); }}
                    aria-label="Назад к финансам"
                    className="w-11 h-11 shrink-0 flex items-center justify-center"
                    style={{
                      borderRadius: "var(--radius-app)",
                      border: "1px solid var(--color-line)",
                      background: "var(--color-paper-warm)",
                      color: "var(--color-ink-soft)",
                    }}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <Button
                    type="button"
                    onClick={() => generieren(false)}
                    loading={aiPending}
                    disabled={saved || !aiReady}
                    icon={<Wand2 className="w-4 h-4" />}
                    className="flex-1"
                  >
                    Сгенерировать карточку с ИИ
                  </Button>
                </div>
              )}
            </div>

            {/* Desktop Action Bar (md+) */}
            <div className="hidden md:flex items-center gap-2">
              <Button
                type="button"
                variant="step-secondary"
                onClick={speichern}
                disabled={saved || !canSaveManual}
                className="flex-1"
              >
                {alreadySold ? "В продажи" : willPublishLive ? "Без ИИ" : "Черновик"}
              </Button>
              <Button
                type="button"
                onClick={() => generieren(false)}
                loading={aiPending}
                disabled={saved || !aiReady}
                icon={<Wand2 className="w-4 h-4" />}
                className="flex-[1.5]"
              >
                Сгенерировать с ИИ
              </Button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => generieren(false)}
              disabled={aiPending || saved || !aiReady}
              title="Перегенерировать"
              aria-label="Перегенерировать с ИИ"
              className="w-11 h-11 shrink-0 flex items-center justify-center transition-opacity disabled:opacity-40"
              style={{
                borderRadius: "var(--radius-app)",
                border: "1px solid var(--color-line)",
                background: "var(--color-paper-warm)",
                color: "var(--color-ink-soft)",
              }}
            >
              <RotateCcw className={`w-4 h-4 ${aiPending ? "animate-spin" : ""}`} />
            </button>
            <Button
              type="button"
              variant="step"
              onClick={speichern}
              disabled={saved || !effectivePriceRaw.trim()}
              className="flex-1"
            >
              {alreadySold
                ? "Сохранить как проданный"
                : willPublishLive
                  ? `Опубликовать (${fotos.length} фото)`
                  : "Сохранить черновик (без фото)"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function UploadProgress({ cur, total, label }: { cur: number; total: number; label: string | null }) {
  const pct = total > 0 ? Math.min(100, Math.round((cur / total) * 100)) : 50;
  return (
    <div className="space-y-1.5 w-full">
      <p className="text-xs font-sans flex items-center gap-2" style={{ color: "var(--color-ink-mute)" }}>
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> {label ?? "Сохраняется…"}
      </p>
      <div className="h-1.5 w-full overflow-hidden" style={{ background: "var(--color-bone)", borderRadius: 999 }}>
        <div className="h-full transition-all duration-300" style={{ width: `${pct}%`, background: "var(--color-coral)" }} />
      </div>
    </div>
  );
}
