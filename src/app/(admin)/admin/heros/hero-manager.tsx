"use client";

import { useState, useTransition, useRef } from "react";
import Image from "next/image";
import {
  DndContext, closestCenter, PointerSensor, KeyboardSensor,
  useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy,
  useSortable, arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2, Upload, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { Input } from "@/components/ui/input";
import {
  heroAnlegenAction, heroSpeichernAction,
  heroLoeschenAction, heroReorderAction, heroBildUploadAction,
  heroVarianteSetzenAction, spotlightConfigSetzenAction,
} from "./actions";
import type { Hero, HeroVariant, SpotlightConfig } from "@/lib/db/heros";

/* ── Sortierbare Listenzeile ─────────────────────────────────────────── */
function HeroRow({
  hero, selected, onSelect,
}: { hero: Hero; selected: boolean; onSelect: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: hero.id });

  return (
    <div
      ref={setNodeRef}
      onClick={onSelect}
      className="flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors border-b"
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        borderBottomColor: 'var(--color-line)',
        background: selected ? 'rgba(232,112,58,0.08)' : 'transparent',
        borderLeft: selected ? '2px solid var(--color-coral)' : '2px solid transparent',
      }}
    >
      <button
        {...attributes} {...listeners}
        className="touch-none"
        style={{ color: 'var(--color-line)' }}
        aria-label="Перетащить"
        onClick={e => e.stopPropagation()}
      >
        <GripVertical className="w-4 h-4" />
      </button>

      {/* Thumbnail */}
      <div className="w-12 h-8 flex-shrink-0 rounded overflow-hidden relative" style={{ background: 'var(--color-paper-warm)' }}>
        {hero.hintergrund_url ? (
          <Image src={hero.hintergrund_url} alt="" fill className="object-cover" sizes="48px" />
        ) : (
          <div className="w-full h-full" style={{ background: 'var(--color-line)' }} />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-medium truncate" style={{ color: 'var(--color-ink)' }}>
          {hero.name || "Без названия"}
        </p>
        <p className="text-[11px]" style={{ color: 'var(--color-ink-mute)' }}>
          {hero.aktiv
            ? <span style={{ color: 'var(--color-coral)' }}>Активен</span>
            : "Неактивен"
          }
        </p>
      </div>
    </div>
  );
}

/* ── Mini-Vorschau (live beim Tippen) ────────────────────────────────── */
function MiniPreview({ form }: { form: Partial<Hero> }) {
  return (
    <div className="relative overflow-hidden mb-4" style={{ height: 120, borderRadius: 'var(--radius-card)', background: 'var(--color-cobalt)' }}>
      {form.hintergrund_url && (
        <Image src={form.hintergrund_url} alt="" fill className="object-cover opacity-60" sizes="400px" />
      )}
      <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(15,20,48,0.85), rgba(15,20,48,0.15))' }} />
      <div className="absolute bottom-0 left-0 p-3">
        {form.eyebrow && (
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'rgba(245,241,234,0.6)', marginBottom: 3 }}>
            {form.eyebrow}
          </p>
        )}
        <p style={{ fontFamily: 'var(--font-display)', fontSize: '18px', lineHeight: 1.05, color: 'var(--color-bone)' }}>
          {form.titel_oben || 'Galerie'}<br />{form.titel_unten || 'der Zeit'}
        </p>
        {form.cta1_text && (
          <span style={{ display: 'inline-block', marginTop: 5, background: 'var(--color-coral)', color: 'white', fontSize: '9px', padding: '3px 10px', borderRadius: 'var(--radius-vintage)' }}>
            {form.cta1_text}
          </span>
        )}
      </div>
    </div>
  );
}

/* ── Haupt-Komponente ────────────────────────────────────────────────── */
export function HeroManager({
  initialHeros, initialVariant, initialSpotlight,
}: { initialHeros: Hero[]; initialVariant: HeroVariant; initialSpotlight: SpotlightConfig }) {
  const toast = useToast();
  const [heros, setHeros] = useState<Hero[]>(initialHeros);
  const [selectedId, setSelectedId] = useState<number | null>(initialHeros[0]?.id ?? null);
  const [form, setForm] = useState<Partial<Hero>>(initialHeros[0] ?? {});
  const [variant, setVariant] = useState<HeroVariant>(initialVariant);
  const [spot, setSpot] = useState<SpotlightConfig>(initialSpotlight);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const formDirty = useRef(false);

  function changeVariant(v: HeroVariant) {
    const prev = variant;
    setVariant(v);
    start(async () => {
      const r = await heroVarianteSetzenAction(v);
      if (r.fehler) { toast.error(r.fehler); setVariant(prev); }
      else toast.success("Сохранено");
    });
  }

  function patchSpot(p: Partial<SpotlightConfig>) {
    setSpot(s => ({ ...s, ...p }));
  }
  function saveSpot() {
    start(async () => {
      const r = await spotlightConfigSetzenAction(spot);
      if (r.fehler) toast.error(r.fehler);
      else toast.success("Spotlight сохранён");
    });
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    const r = await heroBildUploadAction(fd);
    setUploading(false);
    if (r.ok && r.url) { updateForm({ hintergrund_url: r.url }); toast.success("Изображение загружено"); }
    else toast.error(r.error ?? "Ошибка загрузки");
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function selectHero(hero: Hero) {
    setSelectedId(hero.id);
    setForm(hero);
    formDirty.current = false;
  }

  function updateForm(patch: Partial<Hero>) {
    setForm(f => ({ ...f, ...patch }));
    formDirty.current = true;
  }

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldI = heros.findIndex(h => h.id === active.id);
    const newI = heros.findIndex(h => h.id === over.id);
    if (oldI < 0 || newI < 0) return;
    const reordered = arrayMove(heros, oldI, newI);
    setHeros(reordered);
    start(async () => {
      const r = await heroReorderAction(reordered.map(h => h.id));
      if (r.fehler) toast.error(r.fehler);
    });
  }

  function handleNeu() {
    start(async () => {
      const r = await heroAnlegenAction(null, new FormData());
      if (r.fehler) { toast.error(r.fehler); return; }
      window.location.reload();
    });
  }

  function handleSave() {
    if (!selectedId) return;
    start(async () => {
      const r = await heroSpeichernAction(selectedId, form);
      if (r.fehler) { toast.error(r.fehler); return; }
      setHeros(hs => hs.map(h => h.id === selectedId ? { ...h, ...form } as Hero : h));
      formDirty.current = false;
      toast.success("Герой сохранён");
    });
  }

  function handleDelete() {
    const selected = heros.find(h => h.id === selectedId);
    if (!selectedId || !selected) return;
    if (!confirm(`Удалить "${selected.name}"?`)) return;
    start(async () => {
      const r = await heroLoeschenAction(selectedId);
      if (r.fehler) { toast.error(r.fehler); return; }
      const remaining = heros.filter(h => h.id !== selectedId);
      setHeros(remaining);
      const next = remaining[0] ?? null;
      setSelectedId(next?.id ?? null);
      setForm(next ?? {});
    });
  }

  const selected = heros.find(h => h.id === selectedId) ?? null;

  const VARIANTS: { v: HeroVariant; label: string; sub: string }[] = [
    { v: "slider",   label: "Слайдер",  sub: "DB-слайды ниже" },
    { v: "spotlight", label: "Логотип", sub: "Spotlight-эффект" },
    { v: "off",      label: "Выкл.",    sub: "Без героя" },
  ];

  return (
    <div className="space-y-4">

      {/* Welcher Hero auf der Startseite — global */}
      <div
        className="flex flex-wrap items-center gap-3 px-4 py-3"
        style={{ border: '1px solid var(--color-line)', borderRadius: 'var(--radius-card)', background: 'var(--color-bone)' }}
      >
        <span className="text-[13px] font-medium" style={{ color: 'var(--color-ink)' }}>
          Герой на главной:
        </span>
        <div className="flex gap-1.5">
          {VARIANTS.map(({ v, label, sub }) => {
            const active = variant === v;
            return (
              <button
                key={v}
                onClick={() => changeVariant(v)}
                disabled={pending}
                title={sub}
                className="px-3 py-1.5 text-[12px] font-medium transition-colors text-left"
                style={{
                  borderRadius: 'var(--radius-vintage)',
                  border: active ? '1px solid var(--color-coral)' : '1px solid var(--color-line)',
                  background: active ? 'var(--color-coral)' : 'white',
                  color: active ? 'white' : 'var(--color-ink-soft)',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
        <span className="text-[11px]" style={{ color: 'var(--color-ink-mute)', fontFamily: 'var(--font-mono)' }}>
          {variant === 'slider' ? 'Слайды из списка ниже' : variant === 'spotlight' ? 'Анимированный логотип-герой' : 'Главная без секции-героя'}
        </span>
      </div>

      {/* Spotlight-Konfiguration — nur im Logo-Modus */}
      {variant === "spotlight" && (
        <div
          className="px-4 py-4 space-y-3"
          style={{ border: '1px solid var(--color-line)', borderRadius: 'var(--radius-card)', background: 'white' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium" style={{ color: 'var(--color-ink)' }}>
              Настройки Spotlight-героя
            </span>
            <button
              onClick={saveSpot}
              disabled={pending}
              className="flex items-center gap-1.5 text-[12px] font-medium px-3 py-1.5 transition-colors"
              style={{ background: 'var(--color-coral)', color: 'white', borderRadius: 'var(--radius-vintage)' }}
            >
              {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Сохранить
            </button>
          </div>

          <div>
            <label className="eyebrow eyebrow-mute block mb-1">Надпись (eyebrow)</label>
            <Input tone="app" value={spot.eyebrow} onChange={e => patchSpot({ eyebrow: e.target.value })}
              placeholder="Винтаж с историей. Изящество вне времени." />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Кнопка 1 — текст</label>
              <Input tone="app" value={spot.cta1_text} onChange={e => patchSpot({ cta1_text: e.target.value })} placeholder="Открыть каталог" />
            </div>
            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Кнопка 1 — ссылка</label>
              <Input tone="app" value={spot.cta1_href} onChange={e => patchSpot({ cta1_href: e.target.value })} placeholder="/katalog" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Кнопка 2 — текст (необяз.)</label>
              <Input tone="app" value={spot.cta2_text} onChange={e => patchSpot({ cta2_text: e.target.value })} placeholder="— (пусто = без 2-й кнопки)" />
            </div>
            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Кнопка 2 — ссылка</label>
              <Input tone="app" value={spot.cta2_href} onChange={e => patchSpot({ cta2_href: e.target.value })} placeholder="/assistent" />
            </div>
          </div>

          <div>
            <label className="eyebrow eyebrow-mute block mb-1">Размер логотипа: {spot.logo_scale}%</label>
            <input
              type="range" min={40} max={150} step={5} value={spot.logo_scale}
              onChange={e => patchSpot({ logo_scale: Number(e.target.value) })}
              className="w-full accent-[var(--color-coral)]"
            />
            <p className="text-[11px]" style={{ color: 'var(--color-ink-mute)' }}>100% = во всю высоту (как в оригинале)</p>
          </div>
        </div>
      )}

      <div className="flex" style={{ height: 'calc(100vh - 230px)', minHeight: 480, border: '1px solid var(--color-line)', borderRadius: 'var(--radius-card)', overflow: 'hidden' }}>

      {/* LEFT: Liste */}
      <div className="flex flex-col" style={{ width: 260, flexShrink: 0, borderRight: '1px solid var(--color-line)', background: 'var(--color-bone)' }}>
        <div className="flex items-center justify-between px-3 py-2.5" style={{ borderBottom: '1px solid var(--color-line)' }}>
          <span className="text-[13px] font-medium" style={{ color: 'var(--color-ink)' }}>
            Heros <span style={{ color: 'var(--color-ink-mute)' }}>({heros.length})</span>
          </span>
          <button
            onClick={handleNeu}
            disabled={pending}
            className="flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 transition-colors"
            style={{ background: 'var(--color-coral)', color: 'white', borderRadius: 'var(--radius-vintage)' }}
          >
            <Plus className="w-3 h-3" /> Новый
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={heros.map(h => h.id)} strategy={verticalListSortingStrategy}>
              {heros.map(h => (
                <HeroRow key={h.id} hero={h} selected={h.id === selectedId} onSelect={() => selectHero(h)} />
              ))}
            </SortableContext>
          </DndContext>

          {heros.length === 0 && (
            <p className="text-center py-10 text-[13px]" style={{ color: 'var(--color-ink-mute)' }}>
              Нет героев
            </p>
          )}
        </div>
      </div>

      {/* RIGHT: Editor */}
      <div className="flex-1 overflow-y-auto p-5" style={{ background: 'white' }}>
        {!selected ? (
          <p className="text-center py-20 text-[13px]" style={{ color: 'var(--color-ink-mute)' }}>
            Выберите героя из списка
          </p>
        ) : (
          <div className="space-y-4" style={{ maxWidth: 560, margin: '0 auto' }}>

            <MiniPreview form={form} />

            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Внутреннее название</label>
              <Input tone="app" value={form.name ?? ''} onChange={e => updateForm({ name: e.target.value })} placeholder="z.B. Haupthero Sommer 2026" />
            </div>

            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Фоновое изображение / видео</label>
              <div className="flex gap-2">
                <Input
                  tone="app"
                  value={form.hintergrund_url ?? ''}
                  onChange={e => updateForm({ hintergrund_url: e.target.value })}
                  placeholder="/images/hero-stack-1.jpg oder https://..."
                  className="flex-1"
                />
                <label
                  className="flex items-center gap-1.5 px-3 py-2 cursor-pointer text-[12px] flex-shrink-0 transition-colors"
                  style={{ border: '1px solid var(--color-line)', borderRadius: 'var(--radius-vintage)', color: uploading ? 'var(--color-ink-mute)' : 'var(--color-ink-soft)' }}
                >
                  {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {uploading ? '...' : 'Загрузить'}
                  <input type="file" accept="image/*,video/mp4,video/webm" className="sr-only" onChange={handleImageUpload} disabled={uploading} />
                </label>
              </div>
            </div>

            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Надпись (eyebrow)</label>
              <Input tone="app" value={form.eyebrow ?? ''} onChange={e => updateForm({ eyebrow: e.target.value })} placeholder="Винтажная галерея · Алматы" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Заголовок строка 1</label>
                <Input tone="app" value={form.titel_oben ?? ''} onChange={e => updateForm({ titel_oben: e.target.value })} placeholder="Galerie" />
              </div>
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Заголовок строка 2</label>
                <Input tone="app" value={form.titel_unten ?? ''} onChange={e => updateForm({ titel_unten: e.target.value })} placeholder="der Zeit" />
              </div>
            </div>

            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Подзаголовок (курсив)</label>
              <Input tone="app" value={form.untertitel ?? ''} onChange={e => updateForm({ untertitel: e.target.value })} placeholder="Каждый предмет — свидетель эпохи" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Кнопка 1 — текст</label>
                <Input tone="app" value={form.cta1_text ?? ''} onChange={e => updateForm({ cta1_text: e.target.value })} placeholder="Смотреть коллекцию" />
              </div>
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Кнопка 1 — ссылка</label>
                <Input tone="app" value={form.cta1_href ?? '/katalog'} onChange={e => updateForm({ cta1_href: e.target.value })} placeholder="/katalog" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Кнопка 2 — текст (необязательно)</label>
                <Input tone="app" value={form.cta2_text ?? ''} onChange={e => updateForm({ cta2_text: e.target.value || null })} placeholder="О галерее" />
              </div>
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Кнопка 2 — ссылка</label>
                <Input tone="app" value={form.cta2_href ?? ''} onChange={e => updateForm({ cta2_href: e.target.value || null })} placeholder="/about" />
              </div>
            </div>

            <div style={{ borderTop: '1px dashed var(--color-line)', paddingTop: 14 }}>
              <label className="eyebrow eyebrow-mute block mb-1">
                Собственный HTML (необязательно)
              </label>
              <textarea
                value={form.inhalt_html ?? ''}
                onChange={e => updateForm({ inhalt_html: e.target.value || null })}
                placeholder={'<div style="...">Свой дизайн слайда…</div>'}
                spellCheck={false}
                rows={form.inhalt_html ? 8 : 3}
                className="w-full px-3 py-2 text-[12px]"
                style={{
                  border: '1px solid var(--color-line)',
                  borderRadius: 'var(--radius-vintage)',
                  fontFamily: 'var(--font-mono)',
                  color: 'var(--color-ink)',
                  background: 'var(--color-bone)',
                  lineHeight: 1.5,
                  resize: 'vertical',
                }}
              />
              <p className="text-[11px] mt-1" style={{ color: 'var(--color-ink-mute)' }}>
                {form.inhalt_html
                  ? '⚠ HTML заменяет поля выше (eyebrow/заголовок/подзаголовок/кнопки). Фон остаётся. Очистите поле, чтобы вернуть обычный слайд.'
                  : 'Оставьте пустым для обычного слайда. HTML очищается на сервере (script/iframe удаляются).'}
              </p>
            </div>

            <label className="flex items-center gap-3 cursor-pointer py-2">
              <input
                type="checkbox"
                checked={form.aktiv ?? true}
                onChange={e => updateForm({ aktiv: e.target.checked })}
                className="w-4 h-4 accent-[var(--color-coral)]"
              />
              <span className="text-[13px]" style={{ color: 'var(--color-ink)' }}>
                Активен (виден на главной)
              </span>
            </label>

            <div className="flex gap-3 pt-2">
              <button
                onClick={handleSave}
                disabled={pending}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 text-[13px] font-medium transition-colors"
                style={{ background: 'var(--color-coral)', color: 'white', borderRadius: 'var(--radius-vintage)' }}
              >
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Сохранить
              </button>
              <button
                onClick={handleDelete}
                disabled={pending}
                className="flex items-center gap-1.5 px-4 py-2.5 text-[13px] transition-colors"
                style={{ border: '1px solid var(--color-line)', color: 'var(--color-ink-mute)', borderRadius: 'var(--radius-vintage)' }}
              >
                <Trash2 className="w-3.5 h-3.5" /> Удалить
              </button>
            </div>

          </div>
        )}
      </div>
      </div>
    </div>
  );
}
