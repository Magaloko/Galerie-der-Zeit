"use client";

import { normalizeProductLocation } from "@/lib/product-location";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { productInputName } from '@/app/(telegram)/tg/admin/produkte/[id]/editor-model';
import { Input }    from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select }   from "@/components/ui/select";
import { Button }   from "@/components/ui/button";
import { PreisMultiCurrency } from "./preis-multi-currency";
import { SingleMediaUpload } from "@/components/ui/single-media-upload";
import { BildManager } from "./bild-manager";
import { DateienManager } from "./dateien-manager";
import { FormSection } from "./form-section";
import { InstagramUrlsInput } from "./instagram-urls-input";
import { ProduktStoryEditor } from "./produkt-story-editor";
import { KategorieAttributeFelder } from "./kategorie-attribute-felder";
import { KiFuellenBlock } from "./ki-fuellen-block";
import { Trash2, AlertCircle, CheckCircle2, ImagePlus, Eye, Circle, FileText, Send } from "lucide-react";
import { InstagramIcon } from "./instagram-icon";
import Image from "next/image";
import { formatPreis } from "@/lib/utils/preis";
import type { Produkt, Produktbild, Produktdatei } from "@/types/produkt";
import type { Kategorie } from "@/types/produkt";
import type { BrandOption } from "@/types/brand";
import type { KategorieAttribut } from "@/lib/db/kategorie-attribute";
import type { FormState } from "@/app/(admin)/admin/produkte/actions";

interface ProduktFormularProps {
  produkt?:    Produkt;
  kategorien:  Kategorie[];
  /** Aktive Marken (für Brand-Select). */
  brands?:     BrandOption[];
  /** Bestehende Bilder aus produktbilder-Tabelle (nur bei Edit relevant) */
  initialBilder?: Produktbild[];
  /** Bestehende PDF-Präsentationen/Dateien aus produktdateien-Tabelle */
  initialDateien?: Produktdatei[];
  /** Aufgelöste Kategorie-Attribute je kategorie_id (für dynamische „Свойства"). */
  attributDefsByKat?: Record<number, KategorieAttribut[]>;
  action:      (prev: FormState, formData: FormData) => Promise<FormState>;
  loeschenAction?: () => Promise<void>;
}

const ZUSTAND_OPTIONS = [
  { value: "sehr_gut",    label: "Excellent" },
  { value: "gut",         label: "Good"      },
  { value: "akzeptabel",  label: "Fair"      },
  { value: "restauriert", label: "Restored"  },
];

type ProduktSourcingMeta = {
  source_url?: string;
  source_name?: string;
  cost_usd?: number;
  margin_percent?: number;
  usd_to_eur?: number;
  calculated_sale_price_eur?: number;
  notes?: string;
};

function produktSourcingMeta(produkt?: Produkt): ProduktSourcingMeta {
  const raw = produkt?.meta?.sourcing;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as ProduktSourcingMeta;
}

function fmtMetaNumber(v: unknown): string | number {
  return typeof v === "number" && Number.isFinite(v) ? v : "";
}

export function ProduktFormular({
  produkt,
  kategorien,
  brands = [],
  initialBilder = [],
  initialDateien = [],
  attributDefsByKat = {},
  action,
  loeschenAction,
}: ProduktFormularProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  const [deletePending, startDelete] = useTransition();
  const router       = useRouter();
  const pathname     = usePathname();
  const searchParams = useSearchParams();
  const isNewDraft = !state?.published && !!(produkt && !productInputName(produkt.name).trim());

  // Created-Toast: nach Redirect von /produkte/neu → /produkte/[id]?created=1
  const [createdToast, setCreatedToast] = useState(searchParams.get("created") === "1");

  // ?created=1 nach 4s aus URL strippen damit Reload nicht wieder triggered
  useEffect(() => {
    if (!createdToast) return;
    const t = window.setTimeout(() => {
      setCreatedToast(false);
      const params = new URLSearchParams(Array.from(searchParams.entries()));
      params.delete("created");
      const q = params.toString();
      router.replace(q ? `${pathname}?${q}` : pathname);
    }, 4000);
    return () => window.clearTimeout(t);
  }, [createdToast, pathname, router, searchParams]);

  // Save-Animation: kurzer „✓ Сохранено" Flash nach erfolgreichem Save
  // (Pulsate für 2.5s, dann zurück zum neutral state)
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    if (state?.message && state?.savedAt) {
      setJustSaved(true);
      const t = window.setTimeout(() => setJustSaved(false), 2500);
      return () => window.clearTimeout(t);
    }
  }, [state?.message, state?.savedAt]);

  const e = (field: string) => state?.errors?.[field]?.[0];

  const kategorieOptions = [
    { value: "", label: "No category" },
    ...kategorien.map(k => ({ value: String(k.id), label: k.name })),
  ];

  const brandOptions = [
    { value: "", label: "— No brand —" },
    ...brands.map(b => ({ value: b.id, label: b.name })),
  ];

  // ── Optionale Sektionen: offen wenn sie bereits Daten haben, sonst zu ──────
  // Ergebnis: ein frischer Draft ist maximal kompakt (alles zu); ein bereits
  // gepflegtes Produkt zeigt seine vorhandenen Daten sofort (relevant offen).
  const hatMasse     = !!(produkt?.abmessungen && (
    produkt.abmessungen.breite || produkt.abmessungen.hoehe ||
    produkt.abmessungen.tiefe  || produkt.abmessungen.gewicht
  ));
  const hatVideo     = !!produkt?.video_url;
  const sourcingMeta = produktSourcingMeta(produkt);

  // ── Live-Vorschau-State (wie im Newsletter-Editor) ───────────────────────
  // Spiegelt Name + Preis live; Hauptbild kommt aus den bereits gespeicherten
  // Bildern (aktualisiert sich nach Upload beim Reload).
  const [pvName, setPvName] = useState(isNewDraft ? "" : (produkt?.name ?? ""));
  const [mobileTab, setMobileTab] = useState<"basis" | "preise" | "more">("basis");
  const tabClass = (t: "basis" | "preise" | "more") =>
    mobileTab === t ? "space-y-4 lg:space-y-6" : "hidden lg:block lg:space-y-6";
  const [initialStatus] = useState<"verfuegbar" | "reserviert" | "verkauft">(() =>
    produkt?.verkauft
      ? "verkauft"
      : produkt?.reserviert_bis && new Date(produkt.reserviert_bis).getTime() > Date.now()
        ? "reserviert"
        : "verfuegbar"
  );
  const currentStatus = state?.visibility?.status ?? initialStatus;
  const [pvPreis, setPvPreis] = useState<number>(Number(produkt?.preis ?? 0));
  const [pvWaehrung, setPvWaehrung] = useState<"KZT"|"EUR"|"USD"|"RUB">(
    (produkt?.waehrung as "KZT"|"EUR"|"USD"|"RUB"|undefined) ?? "USD"
  );
  const [pvKatId, setPvKatId] = useState<string>(String(produkt?.kategorie_id ?? ""));
  const [pvZustand, setPvZustand] = useState<string>(produkt?.zustand ?? "gut");
  const [pvEra, setPvEra] = useState<string>(produkt?.era ?? "");
  const pvKatName = kategorien.find(k => String(k.id) === pvKatId)?.name ?? null;

  // ── Dynamische Kategorie-Attribute („Свойства") ──────────────────────────
  // Definitionen der aktuell gewählten Kategorie (inkl. Eltern-Kette, server
  // aufgelöst); reagiert auf Kategoriewechsel via pvKatId.
  const aktiveAttribute = attributDefsByKat[Number(pvKatId)] ?? [];
  const initialAttr =
    produkt?.meta && typeof produkt.meta === "object" && !Array.isArray(produkt.meta)
      ? ((produkt.meta as Record<string, unknown>).attribute as Record<string, unknown> | undefined) ?? null
      : null;
  const attrError = (key: string) => e(`attr_${key}`);
  const pvBild =
    initialBilder.find(b => b.ist_hauptbild)?.url ??
    initialBilder[0]?.url ??
    produkt?.hauptbild_url ??
    null;
  const newDraftSteps: Array<{ href: string; tab: "basis" | "preise"; label: string; done: boolean }> = [
    { href: "#produkt-fotos", tab: "basis", label: "Photos", done: initialBilder.length > 0 },
    { href: "#produkt-basis", tab: "basis", label: "Title", done: pvName.trim().length > 0 },
    { href: "#produkt-preis", tab: "preise", label: "Price", done: pvPreis > 0 },
  ];
  const completedNewDraftSteps = newDraftSteps.filter((step) => step.done).length;

  // Condition display (label + color, matching ProduktKarte).
  const ZUSTAND_PV: Record<string, { label: string; color: string }> = {
    sehr_gut:    { label: "Excellent", color: "#7A8B6F" },
    gut:         { label: "Good",      color: "#B08D57" },
    akzeptabel:  { label: "Fair",      color: "#C9956B" },
    restauriert: { label: "Restored",  color: "#8B6F47" },
  };
  const pvZ = ZUSTAND_PV[pvZustand];

  return (
    <form action={formAction} className="space-y-5 lg:space-y-8 w-full min-w-0 max-w-full">

      {isNewDraft && (
        <section
          aria-labelledby="new-product-guide-title"
          className="overflow-hidden border w-full min-w-0"
          style={{
            background: "var(--color-app-surface)",
            borderColor: "var(--color-line)",
            borderRadius: "var(--radius-app-lg)",
          }}
        >
          {/* Kompakte 1-Zeilen-Info auf Mobile, ausführlicher Guide auf Desktop */}
          <div className="px-3.5 py-2.5 lg:p-5 flex items-center lg:items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-medium tracking-[0.16em]" style={{ color: "var(--color-coral)" }}>
                Draft · step {Math.min(completedNewDraftSteps + 1, 3)} of 3
              </p>
              <h2 id="new-product-guide-title" className="hidden lg:block font-serif text-xl mt-1" style={{ color: "var(--color-ink)" }}>
                Essentials first — you can add details later
              </h2>
              <p className="hidden lg:block text-xs mt-1.5 max-w-xl" style={{ color: "var(--color-ink-mute)" }}>
                This is a hidden draft. Customers will not see it until you publish.
              </p>
            </div>
            <span
              className="shrink-0 px-2.5 py-1 text-[11px] font-medium"
              style={{ background: "var(--color-paper-warm)", color: "var(--color-ink-soft)", borderRadius: "var(--radius-pill)" }}
            >
              {completedNewDraftSteps}/3 done
            </span>
          </div>
          <div className="grid grid-cols-3 border-t" style={{ borderColor: "var(--color-line)" }}>
            {newDraftSteps.map((step, index) => (
              <a
                key={step.href}
                href={step.href}
                onClick={() => setMobileTab(step.tab)}
                className="min-w-0 flex items-center justify-center gap-1 px-1.5 py-2.5 text-[11px] lg:text-xs font-medium transition-colors hover:bg-[var(--color-paper-warm)] border-r last:border-r-0"
                style={{ borderColor: "var(--color-line)", color: step.done ? "var(--color-vintage-forest)" : "var(--color-ink-soft)" }}
              >
                {step.done ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <Circle className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{index + 1}. {step.label}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* ─── Created-Toast (nach Erstellen) ──────────────────────── */}
      {createdToast && (
        <div
          className="flex items-center gap-3 px-5 py-4 transition-all"
          style={{
            background:   "rgba(127,140,90,0.12)",
            border:       "1px solid rgba(127,140,90,0.45)",
            borderLeft:   "4px solid #7F8C5A",
            borderRadius: "var(--radius-app)",
            color:        "#52663F",
          }}
        >
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm font-sans">
            <strong>Product created.</strong>{" "}
            Upload photos below — once saved, they will appear on the website.
          </p>
        </div>
      )}

      {state?.errors && Object.keys(state.errors).length > 0 && (
        <div
          className="flex items-start gap-3 px-5 py-4 border"
          style={{
            background:   "color-mix(in srgb, var(--color-vintage-burgundy) 10%, transparent)",
            borderColor:  "color-mix(in srgb, var(--color-vintage-burgundy) 30%, transparent)",
            borderRadius: "var(--radius-app)",
          }}
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: "var(--color-vintage-burgundy)" }} />
          <div>
            <p className="text-sm font-sans font-medium mb-1" style={{ color: "var(--color-vintage-burgundy)" }}>
              Please fix the following errors:
            </p>
            <ul className="text-xs space-y-0.5" style={{ color: "var(--color-vintage-burgundy)" }}>
              {Object.entries(state.errors).map(([field, msgs]) =>
                msgs?.map((msg, i) => (
                  <li key={`${field}-${i}`}>• {msg}</li>
                ))
              )}
            </ul>
          </div>
        </div>
      )}

      {(state?.savedAt ? state.warning : produkt?.kanal_sync_fehler) && <p role="alert" className="text-sm text-red-700">{state?.savedAt ? state.warning : produkt?.kanal_sync_fehler}</p>}
      {/* ── Mobile 3-Tab Navigation (<lg) — alle Felder bleiben in derselben <form> ── */}
      <div
        className="lg:hidden grid grid-cols-3 gap-1 p-1 border w-full min-w-0"
        role="tablist"
        aria-label="Product editor sections"
        style={{
          borderRadius: "var(--radius-app)",
          background: "var(--color-paper-warm)",
          borderColor: "var(--color-line)",
        }}
      >
        {(
          [
            { id: "basis" as const, label: "Basics" },
            { id: "preise" as const, label: "Pricing" },
            { id: "more" as const, label: "More" },
          ]
        ).map((t) => {
          const active = mobileTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobileTab(t.id)}
              className="min-w-0 min-h-[40px] px-2 text-xs font-medium transition-colors truncate"
              style={{
                borderRadius: "calc(var(--radius-app) - 2px)",
                background: active ? "var(--color-app-surface)" : "transparent",
                color: active ? "var(--color-ink)" : "var(--color-ink-mute)",
                boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ── 2-Spalten: links Felder, rechts Live-Vorschau (wie Newsletter-Editor) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start w-full min-w-0">
        <div className="space-y-6 w-full min-w-0">

          {/* ════ TAB 1 «Главное» (Desktop: ganz oben) ════════════════════════ */}
          <div className={tabClass("basis")}>
          {/* ─── Hinweis vor dem ersten Speichern (kein voreiliger DB-Entwurf) ── */}
          {!produkt && (
            <div
              className="px-4 py-3 border text-xs font-sans flex items-center gap-2.5"
              style={{
                background: "var(--color-paper-warm)",
                borderColor: "var(--color-line)",
                borderRadius: "var(--radius-app)",
                color: "var(--color-ink-soft)",
              }}
            >
              <ImagePlus className="w-4 h-4 shrink-0" style={{ color: "var(--color-coral)" }} />
              <span>
                Photos and PDF presentations can be uploaded right after clicking{" "}
                <strong>&ldquo;Create Product&rdquo;</strong> — no GDZ article code is consumed if you leave without saving.
              </span>
            </div>
          )}

          {/* ─── 1. Фотографии (immer ganz oben: erst Galerie, darunter Upload) ── */}
          {produkt && (
            <FormSection
              id="produkt-fotos"
              title="Photos"
              icon={<ImagePlus className="w-4 h-4" style={{ color: "var(--color-coral)" }} />}
              hint={`${initialBilder.length} photos`}
            >
              <BildManager produktId={produkt.id} initialBilder={initialBilder} />
            </FormSection>
          )}

          {/* ─── 2. Fill with AI ── */}
          {produkt && <KiFuellenBlock produktId={produkt.id} />}

          {/* ─── 3. Title and Description ────────────────────── */}
          <FormSection id="produkt-basis" title="Title & Description">
            <Input
              label="Title"
              name="name"
              tone="app"
              required
              defaultValue={isNewDraft ? "" : (produkt?.name_i18n?.en || produkt?.name || "")}
              error={e("name")}
              maxLength={300}
              placeholder="e.g. Biedermeier Chest of Drawers"
              onChange={(ev) => setPvName((ev.target as HTMLInputElement).value)}
            />
            <Textarea
              label="Short Description"
              name="kurzbeschreibung"
              tone="app"
              defaultValue={produkt?.kurzbeschreibung_i18n?.en || produkt?.kurzbeschreibung || ""}
              rows={3}
              maxLength={500}
              placeholder="Brief summary (max 500 characters)"
            />
            <Textarea
              label="Full Description"
              name="beschreibung"
              tone="app"
              defaultValue={produkt?.beschreibung_i18n?.en || produkt?.beschreibung || ""}
              rows={7}
              placeholder="Detailed description, provenance, notable features…"
            />
          </FormSection>

          {/* ─── 4. Visibility (Available / Reserved / Sold) ── */}
          <FormSection id="produkt-sichtbarkeit" title="Visibility">
            <input type="hidden" name="aktiv" value="true" />
            <input type="hidden" name="b2c_mode" value="visible" />

            <fieldset className="space-y-3">
              <legend className="text-xs font-sans uppercase tracking-widest mb-2" style={{ color: "var(--color-ink-soft)" }}>
                Catalog Status
              </legend>
              {[
                {
                  value: "verfuegbar" as const,
                  title: "Available",
                  desc:  "Listed in the catalog with visible price and open for purchase.",
                },
                {
                  value: "reserviert" as const,
                  title: "Reserved",
                  desc:  "Visible in the catalog with price and a Reserved badge (cannot be purchased).",
                },
                {
                  value: "verkauft" as const,
                  title: "Sold",
                  desc:  "Remains in the catalog with photos and description, without price and marked Sold — clients can inquire about similar pieces.",
                },
              ].map(opt => (
                <label key={opt.value} className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="verkaufsstatus"
                    key={`${opt.value}-${state?.savedAt ?? 'initial'}`}
                    value={opt.value}
                    defaultChecked={currentStatus === opt.value}
                    className="w-4 h-4 mt-0.5 accent-[var(--color-coral)]"
                  />
                  <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>
                    <strong>{opt.title}</strong>
                    <span className="block text-xs" style={{ color: "var(--color-ink-mute)" }}>{opt.desc}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="flex flex-wrap gap-6 pt-3 border-t" style={{ borderColor: "var(--color-line)" }}>
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="hidden" name="featured" value="false" />
                <input
                  type="checkbox"
                  name="featured"
                  value="true"
                  defaultChecked={produkt?.featured ?? false}
                  className="w-4 h-4 accent-[var(--color-coral)]"
                />
                <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>
                  Featured (homepage)
                </span>
              </label>
            </div>
          </FormSection>

          {/* ─── 5. Essentials (Category, Condition, Location + Attributes) ──────── */}
          <FormSection title="Essentials">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                label="Category"
                name="kategorie_id"
                tone="app"
                options={kategorieOptions}
                defaultValue={String(produkt?.kategorie_id ?? "")}
                error={e("kategorie_id")}
                onChange={(ev) => setPvKatId((ev.target as HTMLSelectElement).value)}
              />
              <Select
                label="Condition"
                name="zustand"
                tone="app"
                required
                options={ZUSTAND_OPTIONS}
                defaultValue={produkt?.zustand ?? "gut"}
                error={e("zustand")}
                onChange={(ev) => setPvZustand((ev.target as HTMLSelectElement).value)}
              />
            </div>

            <Select
              label="Item Location"
              name="versandstandort"
              tone="app"
              defaultValue={normalizeProductLocation(produkt?.meta?.versandstandort)}
              options={[
                { value: "unknown", label: "To be confirmed" },
                { value: "austria", label: "Vienna / Austria" },
                { value: "almaty", label: "Almaty" },
              ]}
              hint="Current warehouse or gallery location."
            />
          </FormSection>

          {aktiveAttribute.length > 0 && (
            <FormSection
              title="Attributes"
              hint="Depends on selected category"
            >
              <KategorieAttributeFelder
                attribute={aktiveAttribute}
                initial={initialAttr}
                error={attrError}
                tone="app"
              />
            </FormSection>
          )}

          {/* ─── 6. Instagram ── */}
          <FormSection
            title="Instagram"
            icon={<InstagramIcon className="w-4 h-4" style={{ color: "#C13584" }} />}
            hint="Reels & posts · up to 5 per item"
          >
            <p className="text-xs font-sans" style={{ color: "var(--color-ink-mute)" }}>
              Paste a link to an Instagram reel or post (or embed code) — it will appear directly on the product page.
            </p>
            <InstagramUrlsInput
              name="instagram_urls"
              defaultValue={produkt?.instagram_urls ?? []}
            />
          </FormSection>
          </div>

          {/* ════ TAB 2 Pricing & Margin + Details ═════════════════════════ */}
          <div className={tabClass("preise")}>
          <div id="produkt-preis" className="scroll-mt-24">
            <PreiseSektion produkt={produkt} e={e} onPreisChange={setPvPreis} onWaehrungChange={setPvWaehrung} />
          </div>

          <FormSection title="Details">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                label="Era"
                name="era"
                tone="app"
                defaultValue={produkt?.era ?? ""}
                placeholder="e.g. 1920s, Art Deco"
                onChange={(ev) => setPvEra((ev.target as HTMLInputElement).value)}
              />
              <Input
                label="Origin"
                name="herkunft"
                tone="app"
                defaultValue={produkt?.herkunft ?? ""}
                placeholder="e.g. Austria, France, Germany"
              />
              <Input
                label="Material"
                name="material"
                tone="app"
                defaultValue={produkt?.material ?? ""}
                placeholder="e.g. oak, brass, porcelain"
              />
            </div>
          </FormSection>
          </div>

          {/* ════ TAB 3 More (collapsed by default) ═════ */}
          <div className={tabClass("more")}>
          {/* ─── PDF presentation & files ────────────────────────────────────── */}
          {produkt && (
            <FormSection
              id="produkt-dateien"
              title="PDF Presentation & Files"
              icon={<FileText className="w-4 h-4" style={{ color: "var(--color-coral)" }} />}
              hint={initialDateien.length > 0 ? `${initialDateien.length} file(s)` : "Optional · PDF"}
              collapsible
              defaultOpen={initialDateien.length > 0}
            >
              <DateienManager produktId={produkt.id} initialItems={initialDateien} />
            </FormSection>
          )}

          {/* ─── Dimensions & Shipping ─────────────────────────────────────────── */}
          <FormSection
            title="Dimensions & Shipping"
            hint="Optional · for shipping calculation"
            collapsible
            defaultOpen={hatMasse}
          >
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Input
                label="Width (cm)"
                name="abmessungen_breite"
                tone="app"
                type="number" step="0.1" min="0"
                defaultValue={produkt?.abmessungen?.breite ?? ""}
                placeholder="0"
              />
              <Input
                label="Height (cm)"
                name="abmessungen_hoehe"
                tone="app"
                type="number" step="0.1" min="0"
                defaultValue={produkt?.abmessungen?.hoehe ?? ""}
                placeholder="0"
              />
              <Input
                label="Depth (cm)"
                name="abmessungen_tiefe"
                tone="app"
                type="number" step="0.1" min="0"
                defaultValue={produkt?.abmessungen?.tiefe ?? ""}
                placeholder="0"
              />
              <Input
                label="Weight (kg)"
                name="abmessungen_gewicht"
                tone="app"
                type="number" step="0.01" min="0"
                defaultValue={produkt?.abmessungen?.gewicht ?? ""}
                placeholder="0.00"
              />
            </div>
          </FormSection>

          {/* ─── Video (optional) ────────────────────────────────────────── */}
          <FormSection
            title="Video"
            hint="Optional · 1 video per item"
            collapsible
            defaultOpen={hatVideo}
          >
            <SingleMediaUpload
              tone="app"
              label="Product video"
              name="video_url"
              accept="video/mp4,video/webm,video/quicktime"
              variant="video"
              defaultValue={produkt?.video_url ?? ""}
              placeholder="https://… .mp4  or  https://youtu.be/…"
              hint="MP4 (max 100 MB) or YouTube/Vimeo URL"
            />
          </FormSection>

          {/* ─── Technical (Slug, Article Code, Brand, Stock) ─────────────── */}
          <FormSection
            title="Technical"
            hint="Slug, article code, brand, stock"
            collapsible
            defaultOpen={false}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Slug (URL)"
                name="slug"
                tone="app"
                defaultValue={produkt?.slug ?? ""}
                error={e("slug")}
                placeholder="leave empty → generated automatically"
                hint="Generated from the title. Can be edited manually."
              />
              <Input
                label="Article Code"
                name="artikel_code"
                tone="app"
                defaultValue={produkt?.artikel_code ?? ""}
                error={e("artikel_code")}
                placeholder="leave empty → GDZ000001 …"
                hint="Assigned automatically in sequence."
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                label="Brand / Maker"
                name="brand_id"
                tone="app"
                options={brandOptions}
                defaultValue={produkt?.brand_id ?? ""}
              />
              <Input
                label="Stock Quantity"
                name="lagerbestand"
                tone="app"
                type="number"
                min="0"
                defaultValue={produkt?.lagerbestand ?? 1}
                error={e("lagerbestand")}
              />
            </div>
          </FormSection>

          {/* ─── SEO & Hashtags ─────────── */}
          <FormSection
            title="SEO & Hashtags"
            hint="Filled automatically by AI"
            collapsible
            defaultOpen={false}
          >
            <Input
              label="Hashtags / Tags"
              name="tags"
              tone="app"
              defaultValue={produkt?.tags?.join(", ") ?? ""}
              placeholder="vintage, antique, art deco (comma-separated)"
              hint='Generated automatically when you click "Fill with AI"'
            />
            <Input
              label="SEO Title"
              name="seo_titel"
              tone="app"
              defaultValue={produkt?.seo_titel ?? ""}
              placeholder="max 70 characters"
              maxLength={70}
              hint="Uses product title if left empty"
            />
            <Textarea
              label="SEO Description"
              name="seo_beschreibung"
              tone="app"
              defaultValue={produkt?.seo_beschreibung ?? ""}
              placeholder="max 160 characters"
              maxLength={160}
              rows={3}
            />
          </FormSection>

          {/* ─── Sourcing & Margin (optional) ───────── */}
          <FormSection
            title="Sourcing & Margin (internal)"
            hint="Internal · source, USD cost, rate"
            collapsible
            defaultOpen={false}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Source / Supplier"
                name="sourcing_source_name"
                tone="app"
                defaultValue={sourcingMeta.source_name ?? ""}
                placeholder="e.g. dealer, auction house"
                hint="Visible only in admin"
              />
              <Input
                label="Source URL"
                name="sourcing_source_url"
                tone="app"
                type="url"
                defaultValue={sourcingMeta.source_url ?? ""}
                placeholder="https://…"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Input
                label="Cost USD"
                name="sourcing_cost_usd"
                tone="app"
                type="number"
                step="0.01"
                min="0"
                defaultValue={fmtMetaNumber(sourcingMeta.cost_usd)}
                placeholder="0.00"
              />
              <Input
                label="Markup %"
                name="sourcing_margin_percent"
                tone="app"
                type="number"
                step="0.01"
                min="0"
                defaultValue={fmtMetaNumber(sourcingMeta.margin_percent)}
                placeholder="100"
              />
              <Input
                label="USD → EUR"
                name="sourcing_usd_to_eur"
                tone="app"
                type="number"
                step="0.0001"
                min="0"
                defaultValue={fmtMetaNumber(sourcingMeta.usd_to_eur)}
                placeholder="0.92"
              />
              <div className="flex items-end">
                <div
                  className="w-full px-4 py-2.5 border text-sm font-sans"
                  style={{
                    background:   "var(--color-bone)",
                    borderColor:  "var(--color-line)",
                    borderRadius: "var(--radius-app)",
                    color:        "var(--color-ink)",
                  }}
                >
                  <span className="text-xs uppercase tracking-widest block mb-1" style={{ color: "var(--color-ink-mute)" }}>
                    Est. EUR
                  </span>
                  <span className="font-serif text-lg">
                    {typeof sourcingMeta.calculated_sale_price_eur === "number"
                      ? `${sourcingMeta.calculated_sale_price_eur.toLocaleString("en-US", { style: "currency", currency: "EUR" })}`
                      : "—"}
                  </span>
                </div>
              </div>
            </div>

            <Textarea
              label="Sourcing Notes"
              name="sourcing_notes"
              tone="app"
              rows={3}
              defaultValue={sourcingMeta.notes ?? ""}
              placeholder="terms, lot details, shipping, condition…"
            />
          </FormSection>

          {/* ─── Story Blocks ──────────────── */}
          <FormSection
            title="Item Story"
            hint="Optional · blocks: text, photo, quote"
            collapsible
            defaultOpen={false}
          >
            <p className="text-xs font-sans" style={{ color: "var(--color-ink-mute)" }}>
              Compose the product story from blocks. If left empty, the standard description is shown.
            </p>
            <ProduktStoryEditor initial={produkt?.inhalt_blocks ?? []} galerie={initialBilder} />
          </FormSection>
          </div>

        </div>{/* /linke Spalte (Felder) */}

        {/* ── Live-Vorschau (sticky, Desktop) ── */}
        <aside className="hidden lg:block lg:sticky lg:top-6 space-y-2">
          <div
            className="overflow-hidden border"
            style={{
              background:   "var(--color-app-surface)",
              borderColor:  "var(--color-line)",
              borderRadius: "var(--radius-app)",
            }}
          >
            <div className="relative w-full" style={{ aspectRatio: "4/5", background: "var(--color-paper-warm, #E8DFD0)" }}>
              {pvBild ? (
                <Image src={pvBild} alt="" fill sizes="320px" className="object-cover" />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2" style={{ color: "var(--color-ink-mute)" }}>
                  <ImagePlus className="w-6 h-6 opacity-40" />
                  <span className="text-[11px] uppercase tracking-widest">No photo</span>
                </div>
              )}
            </div>
            <div className="p-3">
              <p className="text-[10px] uppercase tracking-widest mb-1.5 flex items-center gap-1" style={{ color: "var(--color-ink-mute)" }}>
                <Eye className="w-3 h-3" /> Preview
              </p>
              {pvKatName && (
                <p className="text-[10px] uppercase font-medium truncate" style={{ letterSpacing: "0.18em", color: "var(--color-coral)" }}>
                  {pvKatName}
                </p>
              )}
              <p className="font-serif text-base line-clamp-2 mt-0.5" style={{ color: "var(--color-ink)" }}>
                {pvName || "Untitled"}
              </p>
              <p className="font-serif text-lg mt-1" style={{ color: "var(--color-ink)" }}>
                {pvPreis > 0 ? formatPreis(pvPreis, pvWaehrung) : "—"}
              </p>
              {/* Zustand + Эпоха (wie im Footer der ProduktKarte) */}
              <div className="mt-2 pt-2 flex items-center justify-between gap-2" style={{ borderTop: "1px dashed rgba(176,141,87,0.25)" }}>
                {pvZ && (
                  <span className="flex items-center gap-1.5 text-[11px]" style={{ color: pvZ.color }}>
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: pvZ.color }} />
                    {pvZ.label}
                  </span>
                )}
                {pvEra.trim() && (
                  <span className="text-[11px] truncate" style={{ color: "var(--color-ink-mute, #998)" }}>
                    {pvEra}
                  </span>
                )}
              </div>
            </div>
          </div>
          <p className="text-[11px] px-1 leading-snug" style={{ color: "var(--color-ink-mute)" }}>
            This is how the card will appear in the catalog. Photos update after upload.
          </p>
        </aside>
      </div>{/* /Grid */}

      {/* ─── Sticky Save-Bar ─────────────────────────────────────────
          Bleibt am unteren Rand sichtbar während des Scrollens — Admin sieht
          immer Save-Button + Status. Auto-Flash bei erfolgreichem Save. */}
      <div
        /* -mx-4 (nicht -mx-6): blutet exakt bis zum Container-Rand. Mobile-Container
           hat px-4 (16px) in /app UND /admin — -mx-6 (24px) schoss 8px je Seite über
           den Viewport. sm:-mx-0 = ab 640px kein Bleed (Desktop unverändert). */
        className="sticky bottom-0 z-30 -mx-4 sm:-mx-0 mt-6 px-4 sm:px-6 py-3 sm:py-4"
        style={{
          paddingBottom: "max(12px, env(safe-area-inset-bottom, 0px))",
          background:   "var(--color-app-bar)",
          backdropFilter: "blur(8px)",
          borderTop:    "1px solid var(--color-line)",
          borderRadius: "var(--radius-app) var(--radius-app) 0 0",
          boxShadow:    justSaved
            ? "0 -2px 12px rgba(127,140,90,0.40), 0 -1px 24px rgba(127,140,90,0.20)"
            : "0 -2px 12px rgba(15,20,48,0.08)",
          transition:   "box-shadow 0.4s ease",
        }}
      >
        <div className="flex items-center justify-between gap-2 sm:gap-3 flex-wrap">
          {/* Status-Anzeige links */}
          <div className="hidden sm:flex items-center gap-2 min-h-[28px]">
            {justSaved ? (
              <div
                className="flex items-center gap-1.5 px-3 py-1 text-xs font-sans transition-all"
                style={{
                  background:    "#7F8C5A",
                  color:         "#FFFFFF",
                  borderRadius:  "var(--radius-app)",
                  letterSpacing: "0.12em",
                  animation:     "savedPulse 0.4s ease-out",
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Saved
              </div>
            ) : isPending ? (
              <span className="text-xs font-sans flex items-center gap-1.5" style={{ color: "var(--color-ink-mute)" }}>
                <span
                  className="w-1.5 h-1.5 rounded-full animate-pulse"
                  style={{ background: "var(--color-coral)" }}
                />
                Saving…
              </span>
            ) : state?.savedAt ? (
              <span className="text-xs font-sans" style={{ color: "var(--color-ink-mute)" }}>
                Saved {new Date(state.savedAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
              </span>
            ) : produkt ? (
              <span className="text-xs font-sans italic" style={{ color: "var(--color-ink-mute)" }}>
                {isNewDraft ? "Draft is hidden · save before publishing" : "Changes are not saved automatically"}
              </span>
            ) : (
              <span className="text-xs font-sans italic" style={{ color: "var(--color-ink-mute)" }}>
                Fill in the form and click &ldquo;Create Product&rdquo;
              </span>
            )}
          </div>

          {/* Buttons right */}
          <div className="flex w-full items-center gap-2 sm:gap-3 lg:w-auto">
            {produkt && loeschenAction && (
              <span className="hidden lg:inline-flex">
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={deletePending}
                  icon={<Trash2 className="w-3 h-3" />}
                  onClick={() => {
                    if (!confirm(`Delete "${produkt.name}"? This action cannot be undone.`)) return;
                    startDelete(async () => { await loeschenAction(); });
                  }}
                >
                  Delete
                </Button>
              </span>
            )}

            <Button
              type="submit"
              variant="step-secondary"
              loading={isPending}
              className="flex-1 lg:flex-none"
            >
              {produkt ? "Save" : "Create Product"}
            </Button>

            {produkt && (
              <Button
                type="submit"
                name="intent"
                value="publish"
                loading={isPending}
                icon={<Send className="w-3.5 h-3.5" />}
                className="flex-[1.3] lg:flex-none"
              >
                <span className="lg:hidden">Telegram</span>
                <span className="hidden lg:inline">Publish to Telegram Channel</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes savedPulse {
          0%   { transform: scale(0.92); opacity: 0; }
          60%  { transform: scale(1.04); opacity: 1; }
          100% { transform: scale(1);    opacity: 1; }
        }
      `}</style>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Preise & Marge Sektion (eigene Komponente wegen Live-Marge-Berechnung)
// ---------------------------------------------------------------------------
function PreiseSektion({
  produkt,
  e,
  onPreisChange,
  onWaehrungChange,
}: {
  produkt?: Produkt;
  e:        (field: string) => string | undefined;
  onPreisChange?: (p: number) => void;
  onWaehrungChange?: (w: "KZT"|"EUR"|"USD"|"RUB") => void;
}) {
  const [einkauf, setEinkauf] = useState<number>(Number(produkt?.einkaufspreis ?? 0));
  const [b2c,     setB2c]     = useState<number>(Number(produkt?.preis ?? 0));

  const marge = b2c > 0 && einkauf > 0
    ? Math.round(((b2c - einkauf) / b2c) * 100)
    : null;

  return (
    <FormSection
      title="Pricing & Margin"
      hint="Net prices · taxes calculated by destination"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input
          label="Purchase Price (net)"
          name="einkaufspreis"
          tone="app"
          type="number"
          step="0.01"
          min="0"
          defaultValue={produkt?.einkaufspreis ?? ""}
          error={e("einkaufspreis")}
          placeholder="0.00"
          hint="Internal, for margin calculation"
          onChange={(ev) => setEinkauf(Number((ev.target as HTMLInputElement).value) || 0)}
        />
        <PreisMultiCurrency
          label="Price"
          name="preis"
          tone="app"
          waehrungName="waehrung"
          defaultPreis={produkt?.preis}
          defaultWaehrung={produkt?.waehrung ?? "USD"}
          required
          error={e("preis")}
          hint="Visible to customers · auto-converts to other currencies"
          onChange={(p, w) => {
            setB2c(p);
            onPreisChange?.(p);
            if (w === "KZT" || w === "EUR" || w === "USD" || w === "RUB") {
              onWaehrungChange?.(w);
            }
          }}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input
          label="Original Price (strikethrough)"
          name="originalpreis"
          tone="app"
          type="number"
          step="0.01"
          min="0"
          defaultValue={produkt?.originalpreis ?? ""}
          error={e("originalpreis")}
          placeholder="0.00"
          hint="To display a discount"
        />
        <div className="flex items-end">
          <div
            className="w-full px-4 py-2.5 border text-sm font-sans"
            style={{
              background:   "var(--color-bone)",
              borderColor:  "var(--color-line)",
              borderRadius: "var(--radius-app)",
              color:        "var(--color-ink)",
            }}
          >
            <span className="text-xs uppercase tracking-widest block mb-1" style={{ color: "var(--color-ink-mute)" }}>
              Margin
            </span>
            {marge !== null ? (
              <span
                className="font-serif text-lg"
                style={{ color: marge >= 50 ? "var(--color-vintage-sage)" : marge >= 20 ? "var(--color-coral)" : "var(--color-vintage-burgundy)" }}
              >
                {marge} %
              </span>
            ) : (
              <span className="text-sm" style={{ color: "var(--color-ink-mute)" }}>—</span>
            )}
          </div>
        </div>
      </div>
    </FormSection>
  );
}
