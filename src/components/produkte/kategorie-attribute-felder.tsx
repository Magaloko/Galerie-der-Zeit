"use client";

import { useEffect, useMemo, useState } from "react";
import { Input }  from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { KategorieAttribut } from "@/lib/db/kategorie-attribute";

/* ──────────────────────────────────────────────────────────────────────────
 * KategorieAttributeFelder — dynamische Produktfelder je nach Kategorie.
 *
 * Rendert die für die gewählte Kategorie aufgelösten Attribute (Phase 1b).
 * Alle Werte werden in EIN Hidden-JSON-Feld (`name`, Default "meta_attribute")
 * serialisiert → die Server-Action schreibt sie nach produkte.meta.attribute.
 * Nur Werte der AKTUELL aktiven Attribute werden gesendet (Kategoriewechsel
 * verwirft Felder anderer Kategorien sauber).
 * ────────────────────────────────────────────────────────────────────────── */

type AttrWert = string | number | boolean | string[];

interface Props {
  /** Aufgelöste Attribut-Definitionen der gewählten Kategorie. */
  attribute: KategorieAttribut[];
  /** Bestehende Werte (produkt.meta.attribute) für Edit. */
  initial?: Record<string, unknown> | null;
  /** Hidden-Feldname (Default "meta_attribute"). */
  name?: string;
  /** Inline-Fehler je attribut_key (vom Server, Key `attr_<key>`). */
  error?: (key: string) => string | undefined;
  /** Optional: wird bei jeder Änderung mit dem aktuellen Payload aufgerufen
   *  (für Flows ohne <form>, z.B. Schnell-Formular mit JSON-POST). */
  onChange?: (payload: Record<string, unknown>) => void;
  tone?: "shop" | "app";
}

function initialWert(def: KategorieAttribut, raw: unknown): AttrWert {
  if (def.typ === "boolean") return raw === true;
  if (def.typ === "multiselect") {
    return Array.isArray(raw) ? raw.map(String) : [];
  }
  if (raw === undefined || raw === null) return "";
  return typeof raw === "string" || typeof raw === "number" ? raw : String(raw);
}

const CUSTOM_SELECT_SENTINEL = "__custom__";

export function KategorieAttributeFelder({
  attribute,
  initial,
  name = "meta_attribute",
  error,
  onChange,
  tone = "app",
}: Props) {
  // Werte-State je attribut_key. Initial aus produkt.meta.attribute.
  const [werte, setWerte] = useState<Record<string, AttrWert>>(() => {
    const out: Record<string, AttrWert> = {};
    for (const def of attribute) out[def.attribut_key] = initialWert(def, initial?.[def.attribut_key]);
    return out;
  });
  // Trackt welche Select-Attribute explizit auf «Другой (свой вариант)» stehen.
  const [customMode, setCustomMode] = useState<Record<string, boolean>>({});

  const setWert = (key: string, v: AttrWert) =>
    setWerte(prev => ({ ...prev, [key]: v }));

  // Lese-Helfer mit Fallback auf den (evtl. nachgeladenen) Initialwert.
  const get = (def: KategorieAttribut): AttrWert =>
    def.attribut_key in werte ? werte[def.attribut_key] : initialWert(def, initial?.[def.attribut_key]);

  // Hidden-Payload: nur Werte der aktuell aktiven Attribute, leere weglassen.
  const payload = useMemo(() => {
    const out: Record<string, AttrWert> = {};
    for (const def of attribute) {
      const v = get(def);
      if (def.typ === "boolean") { out[def.attribut_key] = v === true; continue; }
      if (def.typ === "multiselect") {
        if (Array.isArray(v) && v.length > 0) out[def.attribut_key] = v;
        continue;
      }
      if (def.typ === "number") {
        const s = String(v).trim();
        if (s !== "") out[def.attribut_key] = Number(s);
        continue;
      }
      const s = String(v).trim();
      if (s !== "") out[def.attribut_key] = s;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attribute, werte]);

  // Payload an Eltern melden (Flows ohne <form>). JSON-Key als Dep verhindert
  // Endlos-Loops (payload ist je Render ein neues Objekt).
  const payloadJson = JSON.stringify(payload);
  useEffect(() => {
    onChange?.(JSON.parse(payloadJson));
  }, [payloadJson, onChange]);

  if (attribute.length === 0) {
    return <input type="hidden" name={name} value="{}" />;
  }

  return (
    <div className="space-y-4">
      <input type="hidden" name={name} value={JSON.stringify(payload)} />

      {attribute.map(def => {
        const err   = error?.(def.attribut_key);
        const label = def.label + (def.einheit ? `, ${def.einheit}` : "");

        if (def.typ === "boolean") {
          const checked = get(def) === true;
          return (
            <label key={def.id} className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={checked}
                onChange={e => setWert(def.attribut_key, e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[var(--color-coral)]"
              />
              <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>
                {def.label}
                {def.pflicht && <span className="ml-0.5" style={{ color: "var(--color-vintage-burgundy)" }}>*</span>}
                {err && (
                  <span className="block text-xs" style={{ color: "var(--color-vintage-burgundy)" }}>{err}</span>
                )}
              </span>
            </label>
          );
        }

        if (def.typ === "select") {
          const opts = def.optionen ?? [];
          const curVal = String(get(def) ?? "");
          const isPreset = curVal === "" || opts.some(o => o.value === curVal);
          const isCustom = Boolean(customMode[def.attribut_key]) || !isPreset;
          const selectVal = isCustom ? CUSTOM_SELECT_SENTINEL : curVal;

          return (
            <div key={def.id} className="space-y-2">
              <Select
                label={label}
                tone={tone}
                required={def.pflicht && !isCustom}
                error={isCustom ? undefined : err}
                placeholder="— не выбрано —"
                options={[
                  ...opts.map(o => ({ value: o.value, label: o.label })),
                  { value: CUSTOM_SELECT_SENTINEL, label: "Другой (указать свой)…" },
                ]}
                value={selectVal}
                onChange={e => {
                  const v = (e.target as HTMLSelectElement).value;
                  if (v === CUSTOM_SELECT_SENTINEL) {
                    setCustomMode(prev => ({ ...prev, [def.attribut_key]: true }));
                    if (isPreset) setWert(def.attribut_key, "");
                  } else {
                    setCustomMode(prev => ({ ...prev, [def.attribut_key]: false }));
                    setWert(def.attribut_key, v);
                  }
                }}
              />
              {isCustom && (
                <Input
                  tone={tone}
                  required={def.pflicht}
                  error={err}
                  placeholder={`Укажите свой вариант (${def.label.toLowerCase()})…`}
                  value={curVal}
                  onChange={e => setWert(def.attribut_key, e.target.value)}
                />
              )}
            </div>
          );
        }

        if (def.typ === "multiselect") {
          const opts = def.optionen ?? [];
          const selected = (get(def) as string[]) ?? [];
          return (
            <div key={def.id} className="flex flex-col gap-1.5">
              <span className="text-xs font-sans uppercase tracking-widest" style={{ color: "var(--color-ink-mute)" }}>
                {label}
                {def.pflicht && <span className="ml-0.5" style={{ color: "var(--color-vintage-burgundy)" }}>*</span>}
              </span>
              <div className="flex flex-wrap gap-2">
                {opts.map(o => {
                  const on = selected.includes(o.value);
                  return (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() =>
                        setWert(
                          def.attribut_key,
                          on ? selected.filter(v => v !== o.value) : [...selected, o.value],
                        )
                      }
                      className="px-3 py-1.5 text-sm font-sans transition-colors"
                      style={{
                        borderRadius: "var(--radius-app)",
                        border: `1px solid ${on ? "var(--color-coral)" : "var(--color-line)"}`,
                        background: on ? "rgba(232,112,58,0.10)" : "var(--color-bone)",
                        color: on ? "var(--color-coral-deep, var(--color-coral))" : "var(--color-ink-soft)",
                      }}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
              {err && (
                <p className="text-xs font-sans" style={{ color: "var(--color-vintage-burgundy)" }}>{err}</p>
              )}
            </div>
          );
        }

        // text / number
        return (
          <Input
            key={def.id}
            label={label}
            tone={tone}
            required={def.pflicht}
            error={err}
            type={def.typ === "number" ? "number" : "text"}
            step={def.typ === "number" ? "any" : undefined}
            value={String(get(def) ?? "")}
            onChange={e => setWert(def.attribut_key, (e.target as HTMLInputElement).value)}
          />
        );
      })}
    </div>
  );
}
