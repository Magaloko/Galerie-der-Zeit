"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, Lock } from "lucide-react";
import { setModuleBereicheAction, type BereicheResult } from "./actions";

interface ModuleItem {
  key: string; label: string; group: string; enabled: boolean; protectedKern: boolean;
}

export function BereicheFormular({
  module, groupOrder,
}: {
  module:     ModuleItem[];
  groupOrder: string[];
}) {
  const [state, formAction, isPending] = useActionState<BereicheResult | null, FormData>(
    setModuleBereicheAction, null,
  );

  const initial = Object.fromEntries(module.map(m => [m.key, m.enabled])) as Record<string, boolean>;
  const [flags, setFlags] = useState<Record<string, boolean>>(initial);

  // Dirty nur über umschaltbare (nicht geschützte) Module.
  const toggleable = module.filter(m => !m.protectedKern);
  const dirty = toggleable.some(m => flags[m.key] !== initial[m.key]);
  const allEnabled = toggleable.every(m => flags[m.key] === true);

  return (
    <form action={formAction} className="space-y-5">
      {state?.ok === true && (
        <div className="settings-success flex items-center gap-3 p-4 text-sm font-sans" style={{ color: "#52663F" }}>
          <CheckCircle2 className="w-4 h-4" /> Сохранено.
        </div>
      )}
      {state?.ok === false && (
        <div className="settings-danger flex items-center gap-3 p-4 text-sm font-sans" style={{ color: "#A53E26" }}>
          <AlertCircle className="w-4 h-4" /> {state.fehler}
        </div>
      )}

      {groupOrder.map(group => {
        const items = module.filter(m => m.group === group);
        if (items.length === 0) return null;
        return (
          <section key={group} className="space-y-2">
            <p className="text-[11px] uppercase font-medium" style={{ letterSpacing: "0.18em", color: "var(--color-ink-mute)" }}>
              {group}
            </p>
            <div className="space-y-2">
              {items.map(m => {
                const enabled = m.protectedKern ? true : flags[m.key];
                return (
                  <label
                    key={m.key}
                    className="settings-panel flex items-start gap-4 p-4 transition-colors"
                    style={{
                      borderLeft: `4px solid ${enabled ? "var(--color-sage, #7F8C5A)" : "var(--color-line)"}`,
                      cursor:     m.protectedKern ? "default" : "pointer",
                      opacity:    m.protectedKern ? 0.9 : 1,
                    }}
                  >
                    <div className="shrink-0 mt-1 relative">
                      <input
                        type="checkbox"
                        name={m.key}
                        checked={enabled}
                        disabled={m.protectedKern}
                        onChange={e => {
                          if (m.protectedKern) return;
                          setFlags(prev => ({ ...prev, [m.key]: e.target.checked }));
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-6 rounded-full transition-colors"
                           style={{ background: enabled ? "var(--color-sage, #7F8C5A)" : "#D6CFC0" }} />
                      <div className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform"
                           style={{ transform: enabled ? "translateX(16px)" : "translateX(0)" }} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-3 flex-wrap">
                        <h3 style={{ fontFamily: "var(--font-display)", fontSize: 16, color: "var(--color-ink)" }}>{m.label}</h3>
                        {m.protectedKern ? (
                          <span className="text-[10px] font-mono uppercase tracking-widest flex items-center gap-1"
                                style={{ color: "var(--color-ink-mute, #9B9B9B)" }}>
                            <Lock className="w-3 h-3" /> всегда вкл
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono uppercase tracking-widest"
                                style={{ color: enabled ? "var(--color-sage, #7F8C5A)" : "var(--color-ink-mute, #9B9B9B)" }}>
                            {enabled ? "ВКЛ" : "ВЫКЛ"}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-mono mt-1 opacity-60" style={{ color: "var(--color-ink-mute)" }}>
                        key: {m.key}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>
        );
      })}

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
            setFlags(prev => ({
              ...prev,
              ...Object.fromEntries(toggleable.map(m => [m.key, true])),
            }));
          }}
        >
          Включить всё
        </Button>
        <Button variant="step" type="submit" loading={isPending} disabled={!dirty}>
          Сохранить
        </Button>
      </div>
    </form>
  );
}
