"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  SlidersHorizontal,
  Plus,
  Sparkles,
  FilePlus2,
  Inbox,
  X,
  List,
  Table2,
} from "lucide-react";

export interface MobileKpiCounts {
  gesamt: number;
  aktiv: number;
  niedrig: number;
  sourcingOffen: number;
  featured: number;
  mitQuelle: number;
  entwuerfe: number;
}

interface Props {
  base: string;
  suche: string;
  kategorie: string;
  zustand: string;
  status: string;
  sourcing: string;
  chip: string;
  kategorien: Array<{ id: number; slug: string; name: string }>;
  zustandLabels: Record<string, string>;
  counts: MobileKpiCounts;
}

export function ProdukteMobileControls({
  base,
  suche,
  kategorie,
  zustand,
  status,
  sourcing,
  chip,
  kategorien,
  zustandLabels,
  counts,
}: Props) {
  const router = useRouter();
  const [searchVal, setSearchVal] = useState(suche);
  const [filterOpen, setFilterOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  // Filter-Sheet Draft-State
  const [fKat, setFKat] = useState(kategorie);
  const [fZustand, setFZustand] = useState(zustand);
  const [fStatus, setFStatus] = useState(status);
  const [fSourcing, setFSourcing] = useState(sourcing);

  const activeFilterCount =
    (kategorie ? 1 : 0) +
    (zustand ? 1 : 0) +
    (status ? 1 : 0) +
    (sourcing ? 1 : 0) +
    (chip ? 1 : 0);

  function pushParams(next: {
    suche?: string;
    kategorie?: string;
    zustand?: string;
    status?: string;
    sourcing?: string;
    chip?: string;
  }) {
    const sp = new URLSearchParams();
    if (next.suche?.trim()) sp.set("suche", next.suche.trim());
    if (next.kategorie) sp.set("kategorie", next.kategorie);
    if (next.zustand) sp.set("zustand", next.zustand);
    if (next.status) sp.set("status", next.status);
    if (next.sourcing) sp.set("sourcing", next.sourcing);
    if (next.chip) sp.set("chip", next.chip);
    const qs = sp.toString();
    router.push(qs ? `${base}/produkte?${qs}` : `${base}/produkte`);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    pushParams({
      suche: searchVal,
      kategorie,
      zustand,
      status,
      sourcing,
      chip,
    });
  }

  function openFilterSheet() {
    setFKat(kategorie);
    setFZustand(zustand);
    setFStatus(status);
    setFSourcing(sourcing);
    setFilterOpen(true);
  }

  function applyFilters() {
    setFilterOpen(false);
    pushParams({
      suche: searchVal,
      kategorie: fKat,
      zustand: fZustand,
      status: fStatus,
      sourcing: fSourcing,
      chip: "",
    });
  }

  function resetFilters() {
    setFKat("");
    setFZustand("");
    setFStatus("");
    setFSourcing("");
    setFilterOpen(false);
    pushParams({ suche: searchVal });
  }

  // Aktiver KPI-Chip
  const activeChipId =
    chip === "niedrig"
      ? "niedrig"
      : chip === "featured"
        ? "featured"
        : status === "aktiv" && !sourcing
          ? "aktiv"
          : sourcing === "missing" && !status
            ? "sourcingOffen"
            : sourcing === "source" && !status
              ? "mitQuelle"
              : !status && !sourcing && !chip
                ? "alle"
                : "";

  const kpiChips = [
    {
      id: "alle",
      label: "Все",
      count: counts.gesamt,
      onClick: () => pushParams({ suche: searchVal, kategorie, zustand }),
    },
    {
      id: "aktiv",
      label: "Активны",
      count: counts.aktiv,
      onClick: () => pushParams({ suche: searchVal, kategorie, zustand, status: "aktiv" }),
    },
    {
      id: "niedrig",
      label: "Низкий остаток",
      count: counts.niedrig,
      onClick: () => pushParams({ suche: searchVal, kategorie, zustand, chip: "niedrig" }),
    },
    {
      id: "sourcingOffen",
      label: "Закупка открыта",
      count: counts.sourcingOffen,
      onClick: () => pushParams({ suche: searchVal, kategorie, zustand, sourcing: "missing" }),
    },
    {
      id: "featured",
      label: "Избранные",
      count: counts.featured,
      onClick: () => pushParams({ suche: searchVal, kategorie, zustand, chip: "featured" }),
    },
    {
      id: "mitQuelle",
      label: "С источником",
      count: counts.mitQuelle,
      onClick: () => pushParams({ suche: searchVal, kategorie, zustand, sourcing: "source" }),
    },
  ];

  return (
    <div className="md:hidden space-y-2.5">
      {/* ─── Б. Единая панель: Поиск + Фильтры + Добавить (+) ──────────── */}
      <div className="flex items-center gap-2">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 pointer-events-none absolute top-1/2 -translate-y-1/2"
            style={{ left: 12, color: "#8A7F74" }}
          />
          <input
            type="search"
            value={searchVal}
            onChange={(e) => setSearchVal(e.target.value)}
            placeholder="Название, slug или артикул..."
            className="w-full h-10 text-sm font-sans outline-none transition-colors"
            style={{
              paddingLeft: 38,
              paddingRight: searchVal ? 32 : 12,
              background: "#FFFFFF",
              border: "1px solid #E6DFD3",
              borderRadius: 12,
              color: "#2C2621",
            }}
          />
          {searchVal && (
            <button
              type="button"
              onClick={() => {
                setSearchVal("");
                pushParams({ kategorie, zustand, status, sourcing, chip });
              }}
              aria-label="Очистить поиск"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-full"
              style={{ color: "#8A7F74" }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        {/* Кнопка фильтров */}
        <button
          type="button"
          onClick={openFilterSheet}
          aria-label="Фильтры"
          className="relative w-10 h-10 shrink-0 flex items-center justify-center transition-colors"
          style={{
            background: activeFilterCount > 0 ? "#FDF4EE" : "#FFFFFF",
            border: activeFilterCount > 0 ? "1px solid #E86F2C" : "1px solid #E6DFD3",
            borderRadius: 12,
            color: activeFilterCount > 0 ? "#E86F2C" : "#2C2621",
          }}
        >
          <SlidersHorizontal className="w-4 h-4" />
          {activeFilterCount > 0 && (
            <span
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 text-[10px] font-semibold flex items-center justify-center rounded-full"
              style={{ background: "#E86F2C", color: "#FFFFFF" }}
            >
              {activeFilterCount}
            </span>
          )}
        </button>

        {/* Акцентная кнопка добавления (+) */}
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          aria-label="Добавить товар"
          className="h-10 px-3 shrink-0 inline-flex items-center justify-center gap-1 text-xs font-semibold tracking-wide transition-opacity active:opacity-85"
          style={{
            background: "#E86F2C",
            color: "#FFFFFF",
            borderRadius: 12,
          }}
        >
          <Plus className="w-4 h-4" strokeWidth={2.4} />
          <span className="hidden xs:inline">Добавить</span>
        </button>
      </div>

      {/* ─── В. Segmented Control на всю ширину ────────────────────────── */}
      <div
        className="grid grid-cols-2 p-1"
        style={{
          background: "#EDE7DC",
          borderRadius: 999,
        }}
      >
        <span
          className="h-9 flex items-center justify-center gap-1.5 text-xs font-semibold"
          style={{
            background: "#FFFFFF",
            color: "#2C2621",
            borderRadius: 999,
            boxShadow: "0 1px 3px rgba(44,38,33,0.08)",
          }}
        >
          <List className="w-3.5 h-3.5" /> Список
        </span>
        <Link
          href={`${base}/produkte/inventory`}
          className="h-9 flex items-center justify-center gap-1.5 text-xs font-medium"
          style={{
            color: "#6B6158",
            borderRadius: 999,
          }}
        >
          <Table2 className="w-3.5 h-3.5" /> Склад и финансы
        </Link>
      </div>

      {/* ─── Г. Горизонтальная лента KPI-чипсов (быстрые фильтры) ──────── */}
      <div
        className="flex items-center gap-2 overflow-x-auto pb-0.5 -mx-1 px-1"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {kpiChips.map((item) => {
          const active = activeChipId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="shrink-0 min-h-[36px] px-3.5 inline-flex items-center gap-1.5 text-xs font-sans whitespace-nowrap transition-colors"
              style={{
                borderRadius: 999,
                background: active ? "#2C2621" : "#FFFFFF",
                color: active ? "#FFFFFF" : "#2C2621",
                border: active ? "1px solid #2C2621" : "1px solid #E6DFD3",
              }}
            >
              <span>{item.label}</span>
              <span
                className="font-serif text-[13px]"
                style={{ color: active ? "#F5C2A3" : "#8A7F74" }}
              >
                · {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ─── Bottom Sheet: Добавить (+) ────────────────────────────────── */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center"
          style={{ background: "rgba(44, 38, 33, 0.45)" }}
          onClick={() => setAddOpen(false)}
        >
          <div
            className="w-full max-w-md p-5 space-y-3"
            style={{
              background: "#FAF7F2",
              borderTopLeftRadius: 18,
              borderTopRightRadius: 18,
              paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-1">
              <h2 className="font-serif text-lg" style={{ color: "#2C2621" }}>
                Добавить товар
              </h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Закрыть"
                className="w-9 h-9 flex items-center justify-center rounded-full"
                style={{ color: "#8A7F74" }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <Link
              href={`${base}/produkte/schnell`}
              onClick={() => setAddOpen(false)}
              className="flex items-center gap-3 p-3.5 transition-opacity active:opacity-90"
              style={{
                background: "#E86F2C",
                color: "#FFFFFF",
                borderRadius: 14,
              }}
            >
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: "rgba(255,255,255,0.18)" }}
              >
                <Sparkles className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Быстро + ИИ</p>
                <p className="text-xs opacity-90">Фото, название, цена, Reel и генерация описания</p>
              </div>
            </Link>

            <Link
              href={`${base}/produkte/neu`}
              onClick={() => setAddOpen(false)}
              className="flex items-center gap-3 p-3.5 transition-colors"
              style={{
                background: "#FFFFFF",
                border: "1px solid #E6DFD3",
                borderRadius: 14,
                color: "#2C2621",
              }}
            >
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: "#F7F3EB", color: "#2C2621" }}
              >
                <FilePlus2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Полная форма</p>
                <p className="text-xs" style={{ color: "#8A7F74" }}>
                  Все поля, атрибуты, история и сертификаты
                </p>
              </div>
            </Link>

            <Link
              href={`${base}/produkte/entwuerfe`}
              onClick={() => setAddOpen(false)}
              className="flex items-center justify-between gap-3 p-3.5 transition-colors"
              style={{
                background: "#FFFFFF",
                border: "1px solid #E6DFD3",
                borderRadius: 14,
                color: "#2C2621",
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: "#F7F3EB", color: "#2C2621" }}
                >
                  <Inbox className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Черновики</p>
                  <p className="text-xs" style={{ color: "#8A7F74" }}>
                    Незавершённые карточки и фото из Telegram
                  </p>
                </div>
              </div>
              {counts.entwuerfe > 0 && (
                <span
                  className="min-w-[24px] h-6 px-2 text-xs font-semibold flex items-center justify-center rounded-full shrink-0"
                  style={{ background: "#FDF4EE", color: "#E86F2C", border: "1px solid rgba(232,111,44,0.3)" }}
                >
                  {counts.entwuerfe}
                </span>
              )}
            </Link>
          </div>
        </div>
      )}

      {/* ─── Д. Bottom Sheet: Фильтры ──────────────────────────────────── */}
      {filterOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center"
          style={{ background: "rgba(44, 38, 33, 0.45)" }}
          onClick={() => setFilterOpen(false)}
        >
          <div
            className="w-full max-w-md p-5 space-y-4"
            style={{
              background: "#FAF7F2",
              borderTopLeftRadius: 18,
              borderTopRightRadius: 18,
              paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg" style={{ color: "#2C2621" }}>
                Фильтры
              </h2>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                aria-label="Закрыть"
                className="w-9 h-9 flex items-center justify-center rounded-full"
                style={{ color: "#8A7F74" }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] uppercase tracking-widest mb-1.5" style={{ color: "#8A7F74" }}>
                  Категория
                </label>
                <select
                  value={fKat}
                  onChange={(e) => setFKat(e.target.value)}
                  className="w-full h-11 px-3 text-sm"
                  style={{ background: "#FFFFFF", border: "1px solid #E6DFD3", borderRadius: 12, color: "#2C2621" }}
                >
                  <option value="">Все категории</option>
                  {kategorien.map((k) => (
                    <option key={k.id} value={k.slug}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] uppercase tracking-widest mb-1.5" style={{ color: "#8A7F74" }}>
                    Статус
                  </label>
                  <select
                    value={fStatus}
                    onChange={(e) => setFStatus(e.target.value)}
                    className="w-full h-11 px-3 text-sm"
                    style={{ background: "#FFFFFF", border: "1px solid #E6DFD3", borderRadius: 12, color: "#2C2621" }}
                  >
                    <option value="">Все</option>
                    <option value="aktiv">Активные</option>
                    <option value="entwurf">Черновики</option>
                    <option value="reserviert">Резерв</option>
                    <option value="verkauft">Продано</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-widest mb-1.5" style={{ color: "#8A7F74" }}>
                    Состояние
                  </label>
                  <select
                    value={fZustand}
                    onChange={(e) => setFZustand(e.target.value)}
                    className="w-full h-11 px-3 text-sm"
                    style={{ background: "#FFFFFF", border: "1px solid #E6DFD3", borderRadius: 12, color: "#2C2621" }}
                  >
                    <option value="">Все</option>
                    {Object.entries(zustandLabels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-widest mb-1.5" style={{ color: "#8A7F74" }}>
                  Закупка
                </label>
                <select
                  value={fSourcing}
                  onChange={(e) => setFSourcing(e.target.value)}
                  className="w-full h-11 px-3 text-sm"
                  style={{ background: "#FFFFFF", border: "1px solid #E6DFD3", borderRadius: 12, color: "#2C2621" }}
                >
                  <option value="">Все</option>
                  <option value="missing">Открыто</option>
                  <option value="complete">Готово</option>
                  <option value="source">Есть источник</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={resetFilters}
                className="h-11 px-4 text-xs uppercase font-semibold tracking-widest"
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E6DFD3",
                  borderRadius: 12,
                  color: "#6B6158",
                }}
              >
                Сбросить
              </button>
              <button
                type="button"
                onClick={applyFilters}
                className="flex-1 h-11 px-4 text-xs uppercase font-semibold tracking-widest"
                style={{
                  background: "#E86F2C",
                  color: "#FFFFFF",
                  borderRadius: 12,
                }}
              >
                Применить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
