"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Eye, EyeOff, LayoutGrid, List, SlidersHorizontal } from "lucide-react";
import { MODULE_BY_KEY } from "@/lib/app-modules";
import type { ResolvedGroup } from "@/lib/menu-config";
import type { AdminBadgeCounts } from "@/lib/db/dashboard-v2";
import { setMenuViewAction, setHiddenModulesAction } from "@/app/app/operator-prefs-actions";
import { useToast } from "@/components/ui/toast-provider";
import { TabBarEditor } from "@/components/app/tabbar-editor";

type View = "tiles" | "list";

export function MenuClient({
  badges, initialView, initialTabs, activeKeys, coreGroups, advancedGroups, hidden, moduleLabels, protectedKeys,
}: {
  badges:        AdminBadgeCounts | null;
  initialView:   View;
  initialTabs:   string[];
  activeKeys:    string[];
  coreGroups:    ResolvedGroup[];
  advancedGroups: ResolvedGroup[];
  hidden:        string[];
  moduleLabels:  Record<string, string>;
  protectedKeys: string[];
}) {
  const protectedSet = new Set(protectedKeys);
  const router = useRouter();
  const toast  = useToast();
  const [view, setView] = useState<View>(initialView);
  const [, startView]   = useTransition();
  const [editorOpen, setEditorOpen] = useState(false);
  const [hideMode, setHideMode] = useState(false);
  const [hiddenSet, setHiddenSet] = useState<Set<string>>(new Set(hidden));
  const [, startHide] = useTransition();

  const badgeOf = (key: string) => {
    const bk = MODULE_BY_KEY[key]?.badgeKey;
    return bk && badges ? badges[bk] : undefined;
  };

  const switchView = (v: View) => {
    if (v === view) return;
    setView(v);
    startView(async () => { const r = await setMenuViewAction(v); if (!r.ok) { setView(view); toast.error(r.error ?? "Error"); } });
  };

  const toggleHidden = (key: string) => {
    if (protectedSet.has(key)) return;
    const next = new Set(hiddenSet);
    if (next.has(key)) next.delete(key); else next.add(key);
    setHiddenSet(next);
    startHide(async () => {
      const r = await setHiddenModulesAction([...next]);
      if (!r.ok) toast.error(r.error ?? "Error"); else router.refresh();
    });
  };

  const renderGroups = (groups: ResolvedGroup[]) => groups.map(group => (
    <section key={group.key}>
      <h2 className="text-[11px] uppercase font-medium mb-3 px-1" style={{ letterSpacing: "0.18em", color: "var(--color-ink-mute)" }}>
        {group.label}
      </h2>
      {view === "tiles" ? (
        <ul className="grid grid-cols-3 gap-3">
          {group.module.map(({ key, label }) => {
            const m = MODULE_BY_KEY[key]; if (!m) return null;
            const b = badgeOf(key);
            return (
              <li key={key}>
                <Link href={m.href} className="flex flex-col items-center gap-2" style={{ touchAction: "manipulation" }}>
                  <div className="app-tile relative w-full aspect-square flex items-center justify-center">
                    <m.icon className="w-6 h-6" strokeWidth={1.6} style={{ color: "var(--color-ink-soft)" }} />
                    {b != null && b > 0 && <span className="app-badge absolute top-1.5 right-1.5">{b > 99 ? "99+" : b}</span>}
                  </div>
                  <span className="text-[11px] text-center leading-tight" style={{ color: "var(--color-ink)" }}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="space-y-2">
          {group.module.map(({ key, label }) => {
            const m = MODULE_BY_KEY[key]; if (!m) return null;
            const b = badgeOf(key);
            return (
              <li key={key}>
                <Link href={m.href} className="flex items-center gap-3 px-4 py-3"
                  style={{ background: "var(--color-app-surface)", border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)", touchAction: "manipulation" }}>
                  <m.icon className="w-5 h-5 shrink-0" strokeWidth={1.6} style={{ color: "var(--color-ink-soft)" }} />
                  <span className="flex-1 min-w-0 truncate text-sm" style={{ color: "var(--color-ink)" }}>{label}</span>
                  {b != null && b > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 text-[10px] font-medium flex items-center justify-center"
                          style={{ background: "var(--color-coral)", color: "#fff", borderRadius: 999 }}>{b > 99 ? "99+" : b}</span>
                  )}
                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "var(--color-ink-mute)" }} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  ));

  return (
    <div className="px-4 py-4 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex p-0.5" style={{ background: "var(--color-bone)", borderRadius: "var(--radius-app)" }}>
          {([["tiles", LayoutGrid], ["list", List]] as const).map(([v, Icon]) => (
            <button key={v} type="button" onClick={() => switchView(v)} aria-pressed={view === v}
              className="flex items-center justify-center w-9 h-8 transition-colors"
              style={{ borderRadius: "var(--radius-app)", background: view === v ? "var(--color-app-surface)" : "transparent",
                       color: view === v ? "var(--color-coral)" : "var(--color-ink-mute)",
                       boxShadow: view === v ? "0 1px 2px rgba(0,0,0,0.08)" : "none" }}>
              <Icon className="w-4 h-4" />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setHideMode(h => !h)}
            className="flex items-center gap-1.5 px-3 py-2 text-[11px] uppercase font-medium transition-colors"
            style={{ letterSpacing: "0.12em", border: "1px solid var(--color-line)",
                     color: hideMode ? "var(--color-coral)" : "var(--color-ink-soft)", borderRadius: "var(--radius-app)" }}>
            {hideMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />} Hide
          </button>
          <button type="button" onClick={() => setEditorOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-[11px] uppercase font-medium transition-colors hover:bg-[var(--color-paper-warm)]"
            style={{ letterSpacing: "0.12em", border: "1px solid var(--color-line)", color: "var(--color-ink-soft)", borderRadius: "var(--radius-app)" }}>
            <SlidersHorizontal className="w-3.5 h-3.5" /> Bottom Bar
          </button>
        </div>
      </div>

      {hideMode ? (
        <div className="space-y-3">
          <p className="text-xs px-1" style={{ color: "var(--color-ink-soft)" }}>
            Tap the eye icon to hide sections you do not need from the menu.
          </p>
          <ul className="space-y-2">
          {activeKeys.map(key => {
            const m = MODULE_BY_KEY[key]; if (!m) return null;
            const isHidden = hiddenSet.has(key);
            const protectedK = protectedSet.has(key);
            return (
              <li key={key} className="flex items-center gap-3 px-4 py-3"
                  style={{ background: "var(--color-app-surface)", border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)", opacity: isHidden ? 0.5 : 1 }}>
                <m.icon className="w-5 h-5 shrink-0" strokeWidth={1.6} style={{ color: "var(--color-ink-soft)" }} />
                <span className="flex-1 min-w-0 truncate text-sm" style={{ color: "var(--color-ink)" }}>{moduleLabels[key] ?? m.label}</span>
                <button type="button" onClick={() => toggleHidden(key)} disabled={protectedK}
                  className="row-action disabled:opacity-30" aria-label={isHidden ? "Show" : "Hide"}>
                  {isHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </li>
            );
          })}
          </ul>
        </div>
      ) : (
        <>
          {renderGroups(coreGroups)}
          {advancedGroups.length > 0 && (
            <details className="settings-details">
              <summary className="settings-row settings-summary cursor-pointer">
                <span className="settings-row__body">
                  <span className="settings-row__title">More</span>
                  <span className="settings-row__desc">
                    {advancedGroups.flatMap(group => group.module).length} sections
                  </span>
                </span>
                <ChevronDown className="settings-row__chev settings-summary__chev" />
              </summary>
              <div className="space-y-6 px-1 pt-5">
                {renderGroups(advancedGroups)}
              </div>
            </details>
          )}
        </>
      )}

      {editorOpen && (
        <TabBarEditor initialTabs={initialTabs} activeKeys={activeKeys}
          onClose={() => setEditorOpen(false)} onSaved={() => { setEditorOpen(false); router.refresh(); }} />
      )}
    </div>
  );
}
