"use client";

import { useState, useTransition } from "react";
import {
  DndContext, closestCenter, PointerSensor, KeyboardSensor,
  useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy,
  useSortable, arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, X, Plus, Check, Loader2 } from "lucide-react";
import { APP_MODULES, MODULE_BY_KEY, sanitizeModuleTabs } from "@/lib/app-modules";
import { setTabBarAction } from "@/app/app/operator-prefs-actions";
import { useToast } from "@/components/ui/toast-provider";

/* Tab-Bar-Editor — Bottom-Sheet. Wählt die 3 mittleren Tab-Slots (Сегодня/Меню
   bleiben fix) + Reihenfolge via Drag. Speichert pro Account in der DB. */
export function TabBarEditor({
  initialTabs, activeKeys, onClose, onSaved,
}: {
  initialTabs: string[];
  activeKeys:  string[];
  onClose:  () => void;
  onSaved:  () => void;
}) {
  const toast = useToast();
  const [selected, setSelected] = useState<string[]>(() => sanitizeModuleTabs(initialTabs, activeKeys));
  const [pending, start] = useTransition();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const available = APP_MODULES.filter(m => !selected.includes(m.key) && activeKeys.includes(m.key));

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldI = selected.indexOf(String(active.id));
    const newI = selected.indexOf(String(over.id));
    if (oldI < 0 || newI < 0) return;
    setSelected(arrayMove(selected, oldI, newI));
  };

  const add    = (key: string) => { if (selected.length < 3) setSelected([...selected, key]); };
  const remove = (key: string) => setSelected(selected.filter(k => k !== key));

  const save = () => {
    start(async () => {
      const r = await setTabBarAction(selected);
      if (r.ok) { toast.success("Bottom bar saved"); onSaved(); }
      else toast.error(r.error ?? "Error");
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: "rgba(15,20,48,0.45)" }}
         onClick={onClose}>
      <div className="w-full max-w-md p-5 space-y-5 animate-gdt-header-down"
           style={{ background: "var(--color-paper)", borderTopLeftRadius: 18, borderTopRightRadius: 18,
                    paddingBottom: "calc(20px + env(safe-area-inset-bottom, 0px))" }}
           onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg" style={{ color: "var(--color-ink)" }}>Bottom Bar</h2>
          <button type="button" onClick={onClose} className="row-action" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <p className="text-xs font-sans" style={{ color: "var(--color-ink-mute)" }}>
          &ldquo;Today&rdquo; and &ldquo;Menu&rdquo; are fixed. Choose up to 3 modules for the middle slots and drag to reorder.
        </p>

        {/* Selected (sortable) */}
        <div className="space-y-2">
          {selected.length === 0 && (
            <p className="text-sm" style={{ color: "var(--color-ink-mute)" }}>Nothing selected — add modules below.</p>
          )}
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={selected} strategy={verticalListSortingStrategy}>
              <ul className="space-y-2">
                {selected.map(key => <SortableRow key={key} moduleKey={key} onRemove={() => remove(key)} />)}
              </ul>
            </SortableContext>
          </DndContext>
        </div>

        {/* Verfügbare Module */}
        {selected.length < 3 && available.length > 0 && (
          <div>
            <p className="text-[11px] uppercase font-medium mb-2" style={{ letterSpacing: "0.16em", color: "var(--color-ink-mute)" }}>
              Add
            </p>
            <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto">
              {available.map(m => (
                <button key={m.key} type="button" onClick={() => add(m.key)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs transition-colors hover:bg-[var(--color-paper-warm)]"
                  style={{ border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)", color: "var(--color-ink-soft)" }}>
                  <m.icon className="w-3.5 h-3.5" /> {m.label} <Plus className="w-3 h-3" style={{ color: "var(--color-coral)" }} />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button type="button" onClick={onClose}
            className="flex-1 px-4 py-2.5 text-xs uppercase font-medium tracking-widest transition-opacity hover:opacity-80"
            style={{ border: "1px solid var(--color-line)", color: "var(--color-ink-soft)", borderRadius: "var(--radius-app)" }}>
            Cancel
          </button>
          <button type="button" onClick={save} disabled={pending || selected.length === 0}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-xs uppercase font-medium tracking-widest transition-opacity hover:opacity-90 disabled:opacity-40"
            style={{ background: "var(--color-coral)", color: "#fff", borderRadius: "var(--radius-app)" }}>
            {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Save
          </button>
        </div>
      </div>
    </div>
  );
}

function SortableRow({ moduleKey, onRemove }: { moduleKey: string; onRemove: () => void }) {
  const m = MODULE_BY_KEY[moduleKey];
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: moduleKey });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    background: "var(--color-app-surface)",
    border: "1px solid var(--color-line)",
    borderRadius: "var(--radius-app)",
  };
  if (!m) return null;
  return (
    <li ref={setNodeRef} style={style} className="flex items-center gap-2 px-3 py-2.5">
      <button {...listeners} {...attributes} className="cursor-grab touch-none p-1" aria-label="Reorder"
              style={{ color: "var(--color-ink-mute)" }}>
        <GripVertical className="w-4 h-4" />
      </button>
      <m.icon className="w-4 h-4 shrink-0" style={{ color: "var(--color-ink-soft)" }} />
      <span className="flex-1 min-w-0 truncate text-sm" style={{ color: "var(--color-ink)" }}>{m.label}</span>
      <button type="button" onClick={onRemove} className="row-action" aria-label="Remove">
        <X className="w-4 h-4" />
      </button>
    </li>
  );
}
