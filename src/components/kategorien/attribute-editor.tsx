"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Pencil, X, Check, Loader2, GripVertical, Asterisk } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import {
  attributErstellenAction, attributAktualisierenAction, attributLoeschenAction,
} from "@/app/(admin)/admin/kategorien/attribute-actions";
import type { KategorieAttribut, KategorieAttributTyp } from "@/lib/db/kategorie-attribute";

const TYP_LABEL: Record<KategorieAttributTyp, string> = {
  text: "Текст", number: "Число", select: "Выбор", multiselect: "Мультивыбор", boolean: "Да/Нет",
};

interface Draft {
  id?: number;
  label: string;
  typ: KategorieAttributTyp;
  einheit: string;
  pflicht: boolean;
  optionenText: string;   // komма-getrennt
  sortierung: number;
}

const LEER: Draft = { label: "", typ: "text", einheit: "", pflicht: false, optionenText: "", sortierung: 0 };

function optionenAus(text: string) {
  return text.split(",").map(s => s.trim()).filter(Boolean).map(v => ({ value: v, label: v }));
}

export function AttributeEditor({ kategorieId, initial }: { kategorieId: number; initial: KategorieAttribut[] }) {
  const router = useRouter();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);   // null = kein Formular offen
  const [pending, start] = useTransition();

  const istSelect = draft?.typ === "select" || draft?.typ === "multiselect";

  const oeffnenNeu = () => setDraft({ ...LEER, sortierung: initial.length });
  const oeffnenEdit = (a: KategorieAttribut) => setDraft({
    id: a.id, label: a.label, typ: a.typ, einheit: a.einheit ?? "", pflicht: a.pflicht,
    optionenText: (a.optionen ?? []).map(o => o.label).join(", "), sortierung: a.sortierung,
  });

  const speichern = () => {
    if (!draft) return;
    const input = {
      label: draft.label.trim(),
      typ: draft.typ,
      einheit: draft.einheit.trim() || null,
      pflicht: draft.pflicht,
      optionen: (draft.typ === "select" || draft.typ === "multiselect") ? optionenAus(draft.optionenText) : null,
      sortierung: draft.sortierung,
    };
    if (!input.label) { toast.error("Название обязательно"); return; }
    start(async () => {
      const r = draft.id
        ? await attributAktualisierenAction(draft.id, kategorieId, input)
        : await attributErstellenAction(kategorieId, input);
      if (!r.ok) { toast.error(r.error); return; }
      toast.success("Сохранено");
      setDraft(null);
      router.refresh();
    });
  };

  const loeschen = (a: KategorieAttribut) => {
    if (!confirm(`Удалить атрибут «${a.label}»?`)) return;
    start(async () => {
      const r = await attributLoeschenAction(a.id, kategorieId);
      if (!r.ok) { toast.error(r.error); return; }
      router.refresh();
    });
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-serif text-lg" style={{ color: "var(--color-ink)" }}>Свойства категории</h2>
          <p className="text-xs font-sans" style={{ color: "var(--color-ink-mute)" }}>
            Поля, которые появляются у товара этой категории (наследуются и подкатегориями).
          </p>
        </div>
        {!draft && (
          <button onClick={oeffnenNeu} className="btn-coral btn-coral-sm">
            <Plus className="w-3.5 h-3.5" /> Атрибут
          </button>
        )}
      </div>

      {/* Liste */}
      {initial.length === 0 && !draft && (
        <p className="text-sm" style={{ color: "var(--color-ink-mute)" }}>Пока нет атрибутов.</p>
      )}
      <ul className="space-y-2">
        {initial.map(a => (
          <li key={a.id} className="flex items-center gap-3 px-4 py-3"
              style={{ background: "var(--color-app-surface)", border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)" }}>
            <GripVertical className="w-4 h-4 shrink-0" style={{ color: "var(--color-line)" }} />
            <div className="flex-1 min-w-0">
              <p className="strong truncate flex items-center gap-1.5" style={{ color: "var(--color-ink)" }}>
                {a.label}
                {a.pflicht && <Asterisk className="w-3 h-3" style={{ color: "var(--color-coral)" }} />}
              </p>
              <p className="text-xs" style={{ color: "var(--color-ink-mute)" }}>
                {TYP_LABEL[a.typ]}{a.einheit ? ` · ${a.einheit}` : ""}
                {a.optionen?.length ? ` · ${a.optionen.length} опц.` : ""}
              </p>
            </div>
            <button onClick={() => oeffnenEdit(a)} disabled={pending} className="row-action" title="Изменить"><Pencil className="w-4 h-4" /></button>
            <button onClick={() => loeschen(a)} disabled={pending} className="row-action" title="Удалить"><Trash2 className="w-4 h-4" /></button>
          </li>
        ))}
      </ul>

      {/* Add/Edit-Formular */}
      {draft && (
        <div className="p-4 space-y-3"
             style={{ background: "var(--color-app-surface)", border: "1px solid rgba(232,112,58,0.35)", borderRadius: "var(--radius-app)" }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="field-label block mb-1.5">Название *</label>
              <input className="field-input" value={draft.label} autoFocus
                     onChange={e => setDraft({ ...draft, label: e.target.value })}
                     placeholder="напр. Размер кольца" />
            </div>
            <div>
              <label className="field-label block mb-1.5">Тип</label>
              <select className="field-input" value={draft.typ}
                      onChange={e => setDraft({ ...draft, typ: e.target.value as KategorieAttributTyp })}>
                {(Object.keys(TYP_LABEL) as KategorieAttributTyp[]).map(t => <option key={t} value={t}>{TYP_LABEL[t]}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label block mb-1.5">Единица (необязательно)</label>
              <input className="field-input" value={draft.einheit}
                     onChange={e => setDraft({ ...draft, einheit: e.target.value })} placeholder="см / г" />
            </div>
            <div className="flex items-end gap-4">
              <label className="flex items-center gap-2 text-sm" style={{ color: "var(--color-ink)" }}>
                <input type="checkbox" checked={draft.pflicht} onChange={e => setDraft({ ...draft, pflicht: e.target.checked })} />
                Обязательное
              </label>
            </div>
          </div>
          {istSelect && (
            <div>
              <label className="field-label block mb-1.5">Варианты (через запятую)</label>
              <input className="field-input" value={draft.optionenText}
                     onChange={e => setDraft({ ...draft, optionenText: e.target.value })}
                     placeholder="напр. Золото, Серебро, Платина" />
            </div>
          )}
          <div className="flex items-center gap-2">
            <button onClick={speichern} disabled={pending} className="btn-coral btn-coral-sm">
              {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Сохранить
            </button>
            <button onClick={() => setDraft(null)} disabled={pending} className="btn-line">
              <X className="w-3.5 h-3.5" /> Отмена
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
