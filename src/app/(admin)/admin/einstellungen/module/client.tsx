"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { moduleSpeichernAction, type ToggleResult } from "./actions";
import type { FeatureKey } from "@/lib/db/feature-flags";

interface Props {
  initialFlags: Record<FeatureKey, boolean>;
  keys:         readonly FeatureKey[];
  catalog:      Record<FeatureKey, { label: string; desc: string }>;
}

export function ModuleFormular({ initialFlags, keys, catalog }: Props) {
  const [state, formAction, isPending] = useActionState<ToggleResult | null, FormData>(
    moduleSpeichernAction,
    null,
  );
  // Optimistic UI: Toggle reagiert sofort, Bulk-Save bestätigt
  const [flags, setFlags] = useState<Record<FeatureKey, boolean>>(initialFlags);

  // Dirty-Check: enabled Save-Button nur wenn was geändert wurde
  const dirty = keys.some(k => flags[k] !== initialFlags[k]);
  const allEnabled = keys.every(k => flags[k] === true);

  return (
    <form action={formAction} className="space-y-4">
      {/* Feedback */}
      {state?.ok === true && (
        <div
          className="settings-success flex items-center gap-3 p-4 text-sm font-sans"
          style={{ color: "#52663F" }}
        >
          <CheckCircle2 className="w-4 h-4" /> Сохранено.
        </div>
      )}
      {state?.ok === false && (
        <div
          className="settings-danger flex items-center gap-3 p-4 text-sm font-sans"
          style={{ color: "#A53E26" }}
        >
          <AlertCircle className="w-4 h-4" /> {state.fehler}
        </div>
      )}

      {/* Module-Liste */}
      <div className="space-y-2">
        {keys.map(key => {
          const meta    = catalog[key];
          const enabled = flags[key];
          return (
            <label
              key={key}
              className="settings-panel flex items-start gap-4 p-4 cursor-pointer transition-colors hover:bg-[var(--color-paper-warm)]"
              style={{
                borderLeft:   `4px solid ${enabled ? "var(--color-sage, #7F8C5A)" : "var(--color-line)"}`,
              }}
            >
              {/* Toggle-Switch */}
              <div className="shrink-0 mt-1 relative">
                <input
                  type="checkbox"
                  name={key}
                  checked={enabled}
                  onChange={e => setFlags(prev => ({ ...prev, [key]: e.target.checked }))}
                  className="sr-only peer"
                />
                <div
                  className="w-10 h-6 rounded-full transition-colors"
                  style={{
                    background: enabled ? "var(--color-sage, #7F8C5A)" : "#D6CFC0",
                  }}
                />
                <div
                  className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform"
                  style={{
                    transform: enabled ? "translateX(16px)" : "translateX(0)",
                  }}
                />
              </div>

              {/* Inhalt */}
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-3 flex-wrap">
                  <h3 style={{ fontFamily: "var(--font-display)", fontSize: 16, color: "var(--color-ink)" }}>{meta.label}</h3>
                  <span
                    className="text-[10px] font-mono uppercase tracking-widest"
                    style={{ color: enabled ? "var(--color-sage, #7F8C5A)" : "var(--color-ink-mute, #9B9B9B)" }}
                  >
                    {enabled ? "ВКЛ" : "ВЫКЛ"}
                  </span>
                </div>
                <p className="text-xs font-sans mt-1" style={{ color: "var(--color-ink-soft)" }}>{meta.desc}</p>
                <p className="text-[10px] font-mono mt-1 opacity-60" style={{ color: "var(--color-ink-mute)" }}>
                  key: {key}
                </p>
              </div>
            </label>
          );
        })}
      </div>

      {/* Save-Buttons */}
      <div className="flex justify-end items-center gap-3 pt-2 flex-wrap">
        {dirty && (
          <span className="text-xs font-sans" style={{ color: "var(--color-ink-mute)" }}>
            Есть несохранённые изменения
          </span>
        )}
        <Button
          variant="step-secondary"
          type="submit"
          name="__all_on"
          value="1"
          loading={isPending}
          disabled={allEnabled}
          onClick={() => {
            setFlags(Object.fromEntries(keys.map(k => [k, true])) as Record<FeatureKey, boolean>);
          }}
        >
          Включить всё
        </Button>
        <Button
          variant="step"
          type="submit"
          loading={isPending}
          disabled={!dirty}
        >
          Сохранить
        </Button>
      </div>
    </form>
  );
}
