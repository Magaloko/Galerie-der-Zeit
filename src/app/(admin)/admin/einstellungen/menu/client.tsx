"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ChevronUp, ChevronDown, CheckCircle2, AlertCircle, RotateCcw } from "lucide-react";
import { setMenuConfigAction } from "./actions";
import { defaultMenuConfig, type OperatorMenuConfig } from "@/lib/menu-config";

interface ModuleMeta { key: string; defaultLabel: string }

export function MenuEditor({
  initialConfig, modulesMeta, groupKeys,
}: {
  initialConfig: OperatorMenuConfig;
  modulesMeta:   ModuleMeta[];
  groupKeys:     string[];
}) {
  const [cfg, setCfg] = useState<OperatorMenuConfig>(initialConfig);
  const [isPending, startT] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const labelOf = (key: string) => modulesMeta.find(m => m.key === key)?.defaultLabel ?? key;

  function moveGroup(i: number, dir: -1 | 1) {
    setCfg(c => {
      const g = [...c.groups]; const j = i + dir;
      if (j < 0 || j >= g.length) return c;
      [g[i], g[j]] = [g[j], g[i]];
      return { ...c, groups: g };
    });
  }
  function renameGroup(i: number, label: string) {
    setCfg(c => { const g = [...c.groups]; g[i] = { ...g[i], label }; return { ...c, groups: g }; });
  }
  function moveModule(gi: number, mi: number, dir: -1 | 1) {
    setCfg(c => {
      const g = c.groups.map(x => ({ ...x, modules: [...x.modules] }));
      const arr = g[gi].modules; const j = mi + dir;
      if (j < 0 || j >= arr.length) return c;
      [arr[mi], arr[j]] = [arr[j], arr[mi]];
      return { ...c, groups: g };
    });
  }
  function moveModuleToGroup(key: string, toGroupKey: string) {
    setCfg(c => {
      const g = c.groups.map(x => ({ ...x, modules: x.modules.filter(k => k !== key) }));
      const target = g.find(x => x.key === toGroupKey);
      if (target) target.modules.push(key);
      return { ...c, groups: g };
    });
  }
  function renameModule(key: string, label: string) {
    setCfg(c => {
      const moduleLabels = { ...c.moduleLabels };
      if (label.trim()) moduleLabels[key] = label; else delete moduleLabels[key];
      return { ...c, moduleLabels };
    });
  }

  function save() {
    startT(async () => {
      const r = await setMenuConfigAction(cfg);
      setMsg(r.ok ? { ok: true, text: "Сохранено." } : { ok: false, text: r.error ?? "Ошибка" });
    });
  }
  function reset() { setCfg(defaultMenuConfig()); setMsg(null); }

  return (
    <div className="space-y-5">
      {msg && (
        <div className={msg.ok ? "settings-success" : "settings-danger"} style={{ color: msg.ok ? "#52663F" : "#A53E26" }}>
          <span className="flex items-center gap-2 p-4 text-sm font-sans">
            {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />} {msg.text}
          </span>
        </div>
      )}

      {cfg.groups.map((g, gi) => (
        <section key={g.key} className="settings-panel p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex flex-col">
              <button type="button" onClick={() => moveGroup(gi, -1)} disabled={gi === 0} className="row-action disabled:opacity-30" aria-label="Группа вверх"><ChevronUp className="w-4 h-4" /></button>
              <button type="button" onClick={() => moveGroup(gi, 1)} disabled={gi === cfg.groups.length - 1} className="row-action disabled:opacity-30" aria-label="Группа вниз"><ChevronDown className="w-4 h-4" /></button>
            </div>
            <input value={g.label} onChange={e => renameGroup(gi, e.target.value)} placeholder={g.key}
              className="field-input flex-1 font-medium" />
          </div>

          <ul className="space-y-1.5 pl-2">
            {g.modules.map((key, mi) => (
              <li key={key} className="flex items-center gap-2">
                <div className="flex flex-col">
                  <button type="button" onClick={() => moveModule(gi, mi, -1)} disabled={mi === 0} className="row-action disabled:opacity-30" aria-label="Вверх"><ChevronUp className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => moveModule(gi, mi, 1)} disabled={mi === g.modules.length - 1} className="row-action disabled:opacity-30" aria-label="Вниз"><ChevronDown className="w-3.5 h-3.5" /></button>
                </div>
                <input value={cfg.moduleLabels[key] ?? ""} onChange={e => renameModule(key, e.target.value)}
                  placeholder={labelOf(key)} className="field-input flex-1" />
                <select value={g.key} onChange={e => moveModuleToGroup(key, e.target.value)}
                  className="field-input" style={{ maxWidth: 160 }}>
                  {groupKeys.map(gk => <option key={gk} value={gk}>{cfg.groups.find(x => x.key === gk)?.label || gk}</option>)}
                </select>
                <span className="text-[10px] font-mono opacity-50" style={{ color: "var(--color-ink-mute)" }}>{key}</span>
              </li>
            ))}
            {g.modules.length === 0 && (
              <li className="text-xs" style={{ color: "var(--color-ink-mute)" }}>— пусто —</li>
            )}
          </ul>
        </section>
      ))}

      <div className="flex justify-between items-center pt-2">
        <button type="button" onClick={reset} className="flex items-center gap-1.5 text-xs uppercase tracking-widest"
          style={{ color: "var(--color-ink-mute)" }}><RotateCcw className="w-3.5 h-3.5" /> Сбросить</button>
        <Button variant="step" type="button" onClick={save} loading={isPending}>Сохранить</Button>
      </div>
    </div>
  );
}
