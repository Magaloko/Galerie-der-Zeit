"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Check, Loader2, Trash2, Rocket, AlertTriangle } from "lucide-react";
import {
  entwurfKiFuellenAction,
  entwurfVeroeffentlichenAction,
  entwurfFeldAction,
  entwurfLoeschenAction,
} from "@/app/(admin)/admin/produkte/actions";
import type { ProductReadiness } from "@/lib/product-readiness";

interface Entwurf {
  id:          string;
  name:        string;
  hasNotizen:  boolean;
  preis:       number;
  waehrung:    string;
  kategorieId: string;
  zustand:     string;
  bildUrl:     string | null;
  readiness:   ProductReadiness;
}

const ZUSTAND = [
  { value: "sehr_gut", label: "Отличное" },
  { value: "gut", label: "Хорошее" },
  { value: "akzeptabel", label: "Приемлемое" },
  { value: "restauriert", label: "Реставрировано" },
];
const fieldCls = "px-2 py-1.5 text-sm bg-vintage-parchment border border-vintage-sand text-vintage-ink";
const REQUIRED_LABELS: Record<string, string> = {
  name: "название",
  kategorie_id: "категория",
  preis: "цена",
  waehrung: "валюта",
  lagerbestand: "остаток",
  zustand: "состояние",
  bild: "фото",
  beschreibung: "описание",
  b2c_mode: "видимость",
  tax_exempt: "налог",
};
const PROFIT_LABELS: Record<string, string> = {
  einkaufspreis: "закупка",
  source: "источник",
  acquisition_date: "дата закупки",
  acquisition_cost: "расходы",
  target_margin: "целевая маржа",
  minimum_price: "минимальная цена",
  pricing_rationale: "обоснование цены",
};

function labelFor(field: string, labels: Record<string, string>): string {
  return labels[field] ?? field;
}

export function EntwurfRowClient({
  entwurf, katOptions,
}: {
  entwurf:    Entwurf;
  katOptions: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [preis, setPreis]       = useState(entwurf.preis > 1 ? String(entwurf.preis) : "");
  const [katId, setKatId]       = useState(entwurf.kategorieId);
  const [zustand, setZustand]   = useState(entwurf.zustand);
  const [pending, start]        = useTransition();
  const [flash, setFlash]       = useState<string | null>(null);
  const [gone, setGone]         = useState(false);
  const missingRequired = entwurf.readiness.missing_required;
  const missingProfit = entwurf.readiness.missing_profit;
  const hasCritical = entwurf.readiness.critical.length > 0;

  if (gone) return null;

  const ok = (msg = "✓") => { setFlash(msg); setTimeout(() => setFlash(null), 1800); };
  const fail = (msg: string) => { setFlash(msg); setTimeout(() => setFlash(null), 3000); };

  const speichern = () => start(async () => {
    const r = await entwurfFeldAction(entwurf.id, {
      preis: preis ? parseInt(preis, 10) : undefined,
      kategorie_id: katId ? Number(katId) : null,
      zustand,
    });
    if (r.ok) {
      ok("Сохранено");
      router.refresh();
    } else {
      fail(r.error ?? "Ошибка");
    }
  });

  const kiFuellen = () => start(async () => {
    const r = await entwurfKiFuellenAction(entwurf.id);
    if (r.ok) { ok("ИИ заполнил ✓"); router.refresh(); } else fail(r.error ?? "Ошибка ИИ");
  });

  const veroeffentlichen = () => start(async () => {
    // Felder zuerst sichern (Preis!), dann publizieren.
    await entwurfFeldAction(entwurf.id, {
      preis: preis ? parseInt(preis, 10) : undefined,
      kategorie_id: katId ? Number(katId) : null,
      zustand,
    });
    const r = await entwurfVeroeffentlichenAction(entwurf.id);
    if (r.ok) { setGone(true); router.refresh(); } else fail(r.error ?? "Ошибка");
  });

  const loeschen = () => {
    if (!confirm("Удалить черновик безвозвратно?")) return;
    start(async () => {
      const r = await entwurfLoeschenAction(entwurf.id);
      if (r.ok) setGone(true); else fail(r.error ?? "Ошибка");
    });
  };

  return (
    <div className="flex flex-col sm:flex-row gap-3 p-3 bg-vintage-white border border-vintage-sand" style={{ borderRadius: "var(--radius-card)" }}>
      {/* Thumbnail */}
      <div className="w-full sm:w-24 h-24 shrink-0 overflow-hidden" style={{ background: "var(--color-bone)" }}>
        {entwurf.bildUrl
          /* eslint-disable-next-line @next/next/no-img-element */
          ? <img src={entwurf.bildUrl} alt="" className="w-full h-full object-cover" />
          : <div className="w-full h-full flex items-center justify-center text-vintage-dust text-[10px]">нет фото</div>}
      </div>

      {/* Felder */}
      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-serif text-vintage-espresso truncate" title={entwurf.name}>{entwurf.name}</p>
          <span
            className="inline-flex items-center px-2 py-0.5 text-[10px] font-medium"
            style={{
              borderRadius: "var(--radius-pill)",
              background: missingRequired.length === 0 ? "rgba(82,102,63,.12)" : "rgba(232,112,58,.12)",
              color: missingRequired.length === 0 ? "#52663F" : "var(--color-coral-deep,#A53E26)",
            }}
          >
            {entwurf.readiness.score}%
          </span>
          <span className="text-[10px] uppercase tracking-widest text-vintage-dust">
            {entwurf.readiness.status === "ready_for_review" ? "готов к проверке" : "черновик"}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="number" inputMode="numeric" value={preis} onChange={e => setPreis(e.target.value)}
            placeholder={`Цена ${entwurf.waehrung}`} className={`${fieldCls} w-28`} />
          <select value={katId} onChange={e => setKatId(e.target.value)} className={fieldCls}>
            <option value="">Без категории</option>
            {katOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select value={zustand} onChange={e => setZustand(e.target.value)} className={fieldCls}>
            {ZUSTAND.map(z => <option key={z.value} value={z.value}>{z.label}</option>)}
          </select>
          <button type="button" onClick={speichern} disabled={pending}
            className="px-2.5 py-1.5 text-xs border border-vintage-sand text-vintage-dust hover:bg-vintage-parchment transition-colors" style={{ borderRadius: "var(--radius-vintage)" }}>
            Сохранить
          </button>
        </div>
        {flash && (
          <p className="text-[11px] flex items-center gap-1" style={{ color: flash.includes("✓") || flash === "Сохранено" ? "#52663F" : "var(--color-coral-deep,#A53E26)" }}>
            {(flash.includes("✓") || flash === "Сохранено") && <Check className="w-3 h-3" />}{flash}
          </p>
        )}
        {(missingRequired.length > 0 || missingProfit.length > 0 || hasCritical) && (
          <div className="space-y-1 text-[11px]">
            {missingRequired.length > 0 && (
              <p className="flex flex-wrap items-center gap-1.5" style={{ color: "var(--color-coral-deep,#A53E26)" }}>
                <AlertTriangle className="w-3 h-3" />
                <span>Перед публикацией:</span>
                {missingRequired.map(field => (
                  <span key={field} className="px-1.5 py-0.5 bg-vintage-parchment border border-vintage-sand">
                    {labelFor(field, REQUIRED_LABELS)}
                  </span>
                ))}
              </p>
            )}
            {missingProfit.length > 0 && (
              <p className="flex flex-wrap items-center gap-1.5 text-vintage-dust">
                <span>Для анализа прибыли:</span>
                {missingProfit.map(field => (
                  <span key={field} className="px-1.5 py-0.5 bg-vintage-parchment border border-vintage-sand">
                    {labelFor(field, PROFIT_LABELS)}
                  </span>
                ))}
              </p>
            )}
            {entwurf.readiness.critical.includes("negative_margin") && (
              <p style={{ color: "var(--color-coral-deep,#A53E26)" }}>Закупка выше цены продажи — нужна проверка цены.</p>
            )}
          </div>
        )}
      </div>

      {/* Aktionen */}
      <div className="flex sm:flex-col gap-2 shrink-0">
        <button type="button" onClick={kiFuellen} disabled={pending || !entwurf.hasNotizen}
          title={entwurf.hasNotizen ? "ИИ заполнит поля из заметок" : "Слишком мало текста для ИИ"}
          className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs border border-vintage-gold/50 text-vintage-gold hover:bg-vintage-gold/10 transition-colors disabled:opacity-40"
          style={{ borderRadius: "var(--radius-vintage)" }}>
          {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />} ИИ
        </button>
        <button type="button" onClick={veroeffentlichen} disabled={pending}
          className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium disabled:opacity-40"
          style={{ background: "var(--color-coral)", color: "#fff", borderRadius: "var(--radius-vintage)" }}>
          <Rocket className="w-3.5 h-3.5" /> Опубликовать
        </button>
        <button type="button" onClick={loeschen} disabled={pending}
          className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs border border-vintage-burgundy/40 text-vintage-burgundy hover:bg-vintage-burgundy/10 transition-colors"
          style={{ borderRadius: "var(--radius-vintage)" }}>
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
