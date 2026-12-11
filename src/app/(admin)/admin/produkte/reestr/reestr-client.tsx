"use client";

import { useMemo, useState, useTransition, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Table2,
  BarChart3,
  Trophy,
  Warehouse,
  Download,
  Search,
  Pencil,
  Check,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  RefreshCw,
  List,
  Sparkles,
  ExternalLink,
  MapPin,
  Image as ImageIcon,
  ZoomIn,
  SlidersHorizontal,
  Plus,
  Columns3,
} from "lucide-react";
import {
  calculateReestr,
  formatNativeRevenue,
  buildReestrCsv,
  matchesReestrPeriod,
  type ReestrProduktRaw,
  type ReestrScope,
  type ReestrPeriod,
  type ReestrRow,
} from "@/lib/reestr/finance";
import type { Waehrung, Wechselkurs } from "@/lib/db/wechselkurse";
import {
  reestrEurKursSpeichernAction,
  reestrKategorieAnlegenAction,
  reestrPrefsSpeichernAction,
  reestrProduktFinanzenSpeichernAction,
} from "./actions";

type TabId = "reestr" | "svodka" | "rating" | "sklad" | "locations";
type RatingSort = "profit" | "roi" | "margin" | "revenue";
type TableSortKey =
  | "default"
  | "artikel_code"
  | "name"
  | "name_en"
  | "kategorie"
  | "purchaseEur"
  | "saleOriginal"
  | "saleCurrency"
  | "saleEur"
  | "profitEur"
  | "profitShare"
  | "margin"
  | "roi"
  | "profitPerEur"
  | "verkauft"
  | "erstellt_am"
  | "verkauft_am";
type SortDir = "asc" | "desc";
type PurchaseFilter = "" | "with" | "missing" | "zero";
type ProfitFilter = "" | "positive" | "nonpositive";
type LocationFilter = "" | "almaty" | "austria";
type ActiveCellField = "name" | "name_en" | "purchaseEur" | "saleOriginal" | "verkauft_am";

const CUSTOM_STATUS_STORAGE_KEY = "gdz_reestr_custom_statuses_v1";
const HIDDEN_COLS_STORAGE_KEY = "gdz_reestr_hidden_cols_v1";
const PAGE_SIZE_STORAGE_KEY = "gdz_reestr_page_size_v1";
const DEFAULT_STATUS_OPTIONS = ["yes", "no", "reserved", "on hold", "returned"];
const ADD_OPTION_SENTINEL = "__add_new__";
const PAGE_SIZE_OPTIONS = [10, 30, 50, 100] as const;
type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

type ToggleableColKey =
  | "artikel"
  | "photo"
  | "name_en"
  | "kategorie"
  | "purchase_eur"
  | "purchase_kzt"
  | "sale_orig"
  | "sale_curr"
  | "sale_eur"
  | "sale_kzt"
  | "profit_eur"
  | "profit_kzt"
  | "profit_share"
  | "margin"
  | "roi"
  | "profit_per_eur"
  | "sold"
  | "created_at"
  | "sold_at";

const TOGGLEABLE_COLUMNS: Array<{ key: ToggleableColKey; label: string }> = [
  { key: "artikel", label: "Article Code" },
  { key: "photo", label: "Photo" },
  { key: "name_en", label: "Product (EN)" },
  { key: "kategorie", label: "Category" },
  { key: "purchase_eur", label: "Purchase (EUR)" },
  { key: "purchase_kzt", label: "Purchase (KZT)" },
  { key: "sale_orig", label: "Sale Price (orig.)" },
  { key: "sale_curr", label: "Sale Currency" },
  { key: "sale_eur", label: "Sale (EUR)" },
  { key: "sale_kzt", label: "Sale (KZT)" },
  { key: "profit_eur", label: "Profit (EUR)" },
  { key: "profit_kzt", label: "Profit (KZT)" },
  { key: "profit_share", label: "Profit Share (%)" },
  { key: "margin", label: "Margin (%)" },
  { key: "roi", label: "ROI (%)" },
  { key: "profit_per_eur", label: "Profit per 1 EUR" },
  { key: "sold", label: "Sold" },
  { key: "created_at", label: "Date Added" },
  { key: "sold_at", label: "Date Sold" },
];

interface KategorieOption {
  id: number;
  name: string;
}

interface InventoryMetaProps {
  summary: {
    locations: number;
    tracked_products: number;
    total_stocked: number;
    total_reserved: number;
    low_stock: number;
  } | null;
  locations: Array<{
    id: string;
    name: string;
    code: string;
    is_default: boolean;
  }>;
  levels: Array<{
    id: string;
    produkt_id: string;
    produkt_name: string;
    produkt_slug: string;
    artikel_code: string | null;
    location_name: string;
    stocked_quantity: number;
    reserved_quantity: number;
    available_quantity: number;
    legacy_lagerbestand: number;
  }>;
}

interface Props {
  initialProdukte: ReestrProduktRaw[];
  kategorien: KategorieOption[];
  kurse: Wechselkurs[];
  initialEurToKzt: number;
  base: string;
  inventoryMeta?: InventoryMetaProps;
  /** Standard-Auswahl beim Öffnen ("alle" für /admin/produkte, "verkauft" für Verkaufsbericht) */
  defaultScope?: ReestrScope;
  /** Optional kompakter Modus ohne redundanten View-Umschalter (wenn direkt auf /admin/produkte) */
  embeddedInProdukte?: boolean;
  /** Profil-gespeicherte Seitengröße (10/30/50/100) aus sebo.benutzer.operator_preferences */
  initialPageSize?: PageSizeOption;
  /** Profil-gespeicherte ausgeblendete Spalten aus sebo.benutzer.operator_preferences */
  initialHiddenCols?: string[];
}

function fmtShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("ru-RU");
}

function toDateInputVal(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(iso));
  if (m) return m[1];
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function fmtEur(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return `${val.toLocaleString("ru-RU", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} €`;
}

function fmtKzt(val: number | null | undefined, digits = 0): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return `${val.toLocaleString("ru-RU", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} ₸`;
}

function fmtPct(val: number | null | undefined, digits = 1): string {
  if (val === null || val === undefined) return "—";
  if (!Number.isFinite(val)) return "∞ (0 €)";
  return `${(val * 100).toLocaleString("ru-RU", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

function fmtNative(val: number, curr: Waehrung): string {
  if (!Number.isFinite(val)) return "—";
  const sym: Record<Waehrung, string> = { KZT: "₸", EUR: "€", USD: "$", RUB: "₽" };
  const digits = curr === "KZT" ? 0 : val % 1 === 0 ? 0 : 2;
  return `${val.toLocaleString("ru-RU", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} ${sym[curr]}`;
}

function statusChipStyle(status: ReestrRow["statusLabel"]): { bg: string; color: string; border: string } {
  switch (status) {
    case "Sold":
      return { bg: "rgba(45, 90, 61, 0.10)", color: "var(--color-vintage-forest, #2d5a3d)", border: "rgba(45, 90, 61, 0.25)" };
    case "Reserved":
      return { bg: "rgba(232, 112, 58, 0.10)", color: "var(--color-coral, #e8703a)", border: "rgba(232, 112, 58, 0.30)" };
    case "In Stock":
      return { bg: "rgba(176, 141, 87, 0.12)", color: "#7a5b2b", border: "rgba(176, 141, 87, 0.30)" };
    default:
      return { bg: "rgba(0, 0, 0, 0.05)", color: "var(--color-ink-mute, #6b6560)", border: "rgba(0, 0, 0, 0.12)" };
  }
}

export function ReestrClient({
  initialProdukte,
  kategorien,
  kurse,
  initialEurToKzt,
  base,
  inventoryMeta,
  defaultScope,
  embeddedInProdukte = false,
  initialPageSize,
  initialHiddenCols,
}: Props) {
  const [produkte, setProdukte] = useState<ReestrProduktRaw[]>(initialProdukte);
  const [katList, setKatList] = useState<KategorieOption[]>(kategorien);
  const [statusOptions, setStatusOptions] = useState<string[]>(() => {
    const set = new Set<string>(DEFAULT_STATUS_OPTIONS);
    for (const p of initialProdukte) {
      if (p.reestr_status?.trim()) set.add(p.reestr_status.trim());
    }
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(CUSTOM_STATUS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            for (const s of parsed) if (typeof s === "string" && s.trim()) set.add(s.trim());
          }
        }
      } catch { /* ignore */ }
    }
    return Array.from(set);
  });
  const [dropdownModalOpen, setDropdownModalOpen] = useState(false);
  const [colsModalOpen, setColsModalOpen] = useState(false);
  const [hiddenCols, setHiddenCols] = useState<Set<ToggleableColKey>>(() => {
    if (initialHiddenCols && initialHiddenCols.length > 0) {
      return new Set(initialHiddenCols as ToggleableColKey[]);
    }
    if (typeof window === "undefined") return new Set();
    try {
      const raw = window.localStorage.getItem(HIDDEN_COLS_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set(arr as ToggleableColKey[]);
      }
    } catch { /* ignore */ }
    return new Set();
  });
  const [newStatusDraft, setNewStatusDraft] = useState("");
  const [newKatDraft, setNewKatDraft] = useState("");

  // Direktes Zell-Editing (Klick in beliebige Excel-Zelle)
  const [activeCell, setActiveCell] = useState<{ id: string; field: ActiveCellField } | null>(null);
  const [cellValue, setCellValue] = useState<string>("");
  const [savingCellId, setSavingCellId] = useState<string | null>(null);

  const [savedRate, setSavedRate] = useState<number>(initialEurToKzt);
  const [rateInput, setRateInput] = useState<string>(String(initialEurToKzt));
  const [rateFeedback, setRateFeedback] = useState<{ ok?: string; err?: string } | null>(null);
  const [ratePending, startRateTransition] = useTransition();

  const [tab, setTab] = useState<TabId>("reestr");
  const [scope, setScope] = useState<ReestrScope>(() => {
    if (defaultScope) return defaultScope;
    const hasSold = initialProdukte.some((p) => p.verkauft);
    return hasSold ? "verkauft" : "alle";
  });
  const [period, setPeriod] = useState<ReestrPeriod>("all");
  const [search, setSearch] = useState("");
  const [selectedKat, setSelectedKat] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState<"" | Waehrung>("");
  const [purchaseFilter, setPurchaseFilter] = useState<PurchaseFilter>("");
  const [profitFilter, setProfitFilter] = useState<ProfitFilter>("");
  const [locationFilter, setLocationFilter] = useState<LocationFilter>("");
  const [sortKey, setSortKey] = useState<TableSortKey>("artikel_code");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [pageSize, setPageSize] = useState<PageSizeOption>(() => {
    if (initialPageSize && PAGE_SIZE_OPTIONS.includes(initialPageSize)) return initialPageSize;
    if (typeof window === "undefined") return 30;
    try {
      const saved = Number(window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
      if (PAGE_SIZE_OPTIONS.includes(saved as PageSizeOption)) return saved as PageSizeOption;
    } catch { /* ignore */ }
    return 30;
  });
  const [page, setPage] = useState<number>(1);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const [ratingSort, setRatingSort] = useState<RatingSort>("profit");

  // Inline-Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPurchase, setEditPurchase] = useState<string>("");
  const [editSale, setEditSale] = useState<string>("");
  const [editCurrency, setEditCurrency] = useState<Waehrung>("KZT");
  const [editKatId, setEditKatId] = useState<string>("");
  const [editQty, setEditQty] = useState<string>("1");
  const [editNote, setEditNote] = useState<string>("");
  const [rowError, setRowError] = useState<string | null>(null);
  const [rowPending, startRowTransition] = useTransition();

  // Bild-Zoom-Lightbox (Klick auf Spalte C «Фото»)
  const [zoomItem, setZoomItem] = useState<{
    url: string;
    name: string;
    artikel_code: string | null;
    id: string;
    priceLabel: string;
  } | null>(null);

  useEffect(() => {
    if (!zoomItem) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setZoomItem(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomItem]);

  const parsedRate = Number(rateInput.replace(",", "."));
  const liveRate = Number.isFinite(parsedRate) && parsedRate > 1 ? parsedRate : savedRate;
  const rateDirty = Number.isFinite(parsedRate) && Math.abs(parsedRate - savedRate) > 0.0001;

  // Zähler für Scope-Buttons (ungefiltert)
  const counts = useMemo(() => {
    let sold = 0;
    let inStock = 0;
    for (const p of produkte) {
      if (p.verkauft) sold += 1;
      else inStock += 1;
    }
    return { alle: produkte.length, verkauft: sold, bestand: inStock };
  }, [produkte]);

  // Gefilterte Produkte für aktiven Scope + Zeitraum + Suche + Kategorie + Währung + EK + Lokation
  const filteredProdukte = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    return produkte.filter((p) => {
      if (scope === "verkauft" && !p.verkauft) return false;
      if (scope === "bestand" && p.verkauft) return false;
      if (!matchesReestrPeriod(p, period, now)) return false;
      if (selectedKat) {
        const katName = p.kategorie_name?.trim() || "Без категории";
        if (katName !== selectedKat) return false;
      }
      if (currencyFilter && (p.waehrung || "KZT").toUpperCase() !== currencyFilter) return false;
      if (purchaseFilter === "with" && (p.einkaufspreis === null || p.einkaufspreis === undefined)) return false;
      if (purchaseFilter === "missing" && p.einkaufspreis !== null && p.einkaufspreis !== undefined) return false;
      if (purchaseFilter === "zero" && p.einkaufspreis !== 0) return false;
      if (locationFilter) {
        const loc = (p.versandstandort ?? "").trim().toLowerCase();
        if (locationFilter === "almaty" && loc !== "almaty" && loc !== "алматы" && loc !== "kz") return false;
        if (locationFilter === "austria" && loc !== "austria" && loc !== "wien" && loc !== "vienna" && loc !== "at") return false;
      }
      if (q) {
        const hay = `${p.name} ${p.name_en ?? ""} ${p.artikel_code ?? ""} ${p.slug} ${p.kategorie_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [produkte, scope, period, selectedKat, currencyFilter, purchaseFilter, locationFilter, search]);

  // Hauptberechnung (alle Formeln dynamisch am liveRate)
  const rawCalc = useMemo(
    () => calculateReestr(filteredProdukte, liveRate, kurse),
    [filteredProdukte, liveRate, kurse],
  );

  // Optional nach Gewinn (positiv / ≤ 0) nachfiltern + Spalten-Sortierung anwenden
  const calc = useMemo(() => {
    let baseResult = rawCalc;
    if (profitFilter) {
      const matchingIds = new Set(
        rawCalc.rows
          .filter((r) => (profitFilter === "positive" ? r.profitEur > 0 : r.profitEur <= 0))
          .map((r) => r.produkt.id),
      );
      baseResult = calculateReestr(
        filteredProdukte.filter((p) => matchingIds.has(p.id)),
        liveRate,
        kurse,
      );
    }

    if (sortKey === "default") return baseResult;

    const dir = sortDir === "asc" ? 1 : -1;
    const numVal = (v: number | null | undefined) => {
      if (v === null || v === undefined) return Number.NEGATIVE_INFINITY;
      return v;
    };
    const sortedRows = [...baseResult.rows].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "artikel_code":
          cmp = (a.produkt.artikel_code ?? "ZZZ").localeCompare(b.produkt.artikel_code ?? "ZZZ", "en", { numeric: true });
          break;
        case "name":
          cmp = a.produkt.name.localeCompare(b.produkt.name, "ru");
          break;
        case "name_en":
          cmp = (a.produkt.name_en ?? "").localeCompare(b.produkt.name_en ?? "", "en");
          break;
        case "kategorie":
          cmp = (a.produkt.kategorie_name ?? "").localeCompare(b.produkt.kategorie_name ?? "", "ru");
          break;
        case "purchaseEur":
          cmp = a.purchaseEur - b.purchaseEur;
          break;
        case "saleOriginal":
          cmp = a.saleOriginal - b.saleOriginal;
          break;
        case "saleCurrency":
          cmp = a.saleCurrency.localeCompare(b.saleCurrency);
          break;
        case "saleEur":
          cmp = a.saleEur - b.saleEur;
          break;
        case "profitEur":
          cmp = a.profitEur - b.profitEur;
          break;
        case "profitShare":
          cmp = a.profitShare - b.profitShare;
          break;
        case "margin":
          cmp = numVal(a.margin) - numVal(b.margin);
          break;
        case "roi":
          cmp = numVal(a.roi) - numVal(b.roi);
          break;
        case "profitPerEur":
          cmp = numVal(a.profitPerEur) - numVal(b.profitPerEur);
          break;
        case "verkauft":
          cmp = Number(a.produkt.verkauft) - Number(b.produkt.verkauft);
          break;
        case "erstellt_am": {
          const ta = Date.parse(a.produkt.erstellt_am || "") || 0;
          const tb = Date.parse(b.produkt.erstellt_am || "") || 0;
          cmp = ta - tb;
          break;
        }
        case "verkauft_am": {
          const ta = a.produkt.verkauft_am ? (Date.parse(a.produkt.verkauft_am) || 0) : -1;
          const tb = b.produkt.verkauft_am ? (Date.parse(b.produkt.verkauft_am) || 0) : -1;
          cmp = ta - tb;
          break;
        }
      }
      return cmp * dir;
    }).map((r, i) => ({ ...r, index: i + 1 }));

    return { ...baseResult, rows: sortedRows };
  }, [rawCalc, profitFilter, filteredProdukte, liveRate, kurse, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(calc.rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pagedRows = useMemo(
    () => calc.rows.slice(pageStart, pageStart + pageSize),
    [calc.rows, pageStart, pageSize],
  );

  function handlePageSizeChange(next: PageSizeOption) {
    setPageSize(next);
    setPage(1);
    try {
      window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(next));
    } catch { /* ignore */ }
    void reestrPrefsSpeichernAction({ pageSize: next }).catch(() => {});
    if (typeof tableScrollRef.current?.scrollTo === "function") {
      tableScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    } else if (tableScrollRef.current) {
      tableScrollRef.current.scrollTop = 0;
    }
  }

  function goToPage(nextPage: number) {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setPage(clamped);
    if (typeof tableScrollRef.current?.scrollTo === "function") {
      tableScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    } else if (tableScrollRef.current) {
      tableScrollRef.current.scrollTop = 0;
    }
  }

  const activeFiltersCount =
    (search.trim() ? 1 : 0) +
    (selectedKat ? 1 : 0) +
    (currencyFilter ? 1 : 0) +
    (purchaseFilter ? 1 : 0) +
    (profitFilter ? 1 : 0) +
    (locationFilter ? 1 : 0) +
    (period !== "all" ? 1 : 0);

  function toggleSort(key: TableSortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      // Zahlen standardmäßig absteigend, Text/Artikelnummer aufsteigend
      const textKeys: TableSortKey[] = ["artikel_code", "name", "name_en", "kategorie", "saleCurrency"];
      setSortDir(textKeys.includes(key) ? "asc" : "desc");
    }
  }

  function resetAllFilters() {
    setSearch("");
    setSelectedKat("");
    setCurrencyFilter("");
    setPurchaseFilter("");
    setProfitFilter("");
    setLocationFilter("");
    setPeriod("all");
    setSortKey("artikel_code");
    setSortDir("asc");
  }

  function renderSortIcon(key: TableSortKey) {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-45 inline ml-1" />;
    return sortDir === "asc"
      ? <ArrowUp className="w-3 h-3 inline ml-1" style={{ color: "#FDE4CF" }} />
      : <ArrowDown className="w-3 h-3 inline ml-1" style={{ color: "#FDE4CF" }} />;
  }

  // Separater Lagerbestand (Tab «Складской учёт») — immer alle unverkauften Artikel (+ Such-/Kat-Filter)
  const skladProdukte = useMemo(() => {
    const q = search.trim().toLowerCase();
    return produkte.filter((p) => {
      if (p.verkauft) return false;
      if (selectedKat) {
        const katName = p.kategorie_name?.trim() || "Без категории";
        if (katName !== selectedKat) return false;
      }
      if (q) {
        const hay = `${p.name} ${p.name_en ?? ""} ${p.artikel_code ?? ""} ${p.kategorie_name ?? ""} ${p.versandstandort ?? ""} ${p.reestr_note ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [produkte, selectedKat, search]);

  const skladCalc = useMemo(
    () => calculateReestr(skladProdukte, liveRate, kurse),
    [skladProdukte, liveRate, kurse],
  );

  // Sortiertes Ranking für Tab «Рейтинг»
  const sortedRanking = useMemo(() => {
    const copy = [...calc.rows];
    copy.sort((a, b) => {
      if (ratingSort === "profit") return b.profitEur - a.profitEur;
      if (ratingSort === "revenue") return b.saleEur - a.saleEur;
      if (ratingSort === "margin") return (b.margin ?? -999) - (a.margin ?? -999);
      // ROI: Infinity ganz oben
      const ra = a.roi === null ? -999 : a.roi;
      const rb = b.roi === null ? -999 : b.roi;
      if (ra === rb) return b.profitEur - a.profitEur;
      return rb - ra;
    });
    return copy.map((row, i) => ({ ...row, rank: i + 1 }));
  }, [calc.rows, ratingSort]);

  // Alle vorkommenden Kategorien für Filter-Dropdown
  const filterKategorien = useMemo(() => {
    const set = new Set<string>();
    for (const p of produkte) {
      set.add(p.kategorie_name?.trim() || "Без категории");
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ru"));
  }, [produkte]);

  function handleSaveRate() {
    if (!Number.isFinite(parsedRate) || parsedRate <= 1) {
      setRateFeedback({ err: "Введите корректный курс (например, 502.74)" });
      return;
    }
    setRateFeedback(null);
    startRateTransition(async () => {
      const res = await reestrEurKursSpeichernAction(parsedRate);
      if (res.ok) {
        setSavedRate(parsedRate);
        setRateFeedback({ ok: "Курс сохранён" });
      } else {
        setRateFeedback({ err: res.fehler ?? "Ошибка" });
      }
    });
  }

  function startEdit(row: ReestrRow) {
    setRowError(null);
    setEditingId(row.produkt.id);
    setEditPurchase(row.hasPurchasePrice ? String(row.purchaseEur) : "");
    setEditSale(String(row.saleOriginal));
    setEditCurrency(row.saleCurrency);
    setEditKatId(row.produkt.kategorie_id ? String(row.produkt.kategorie_id) : "");
    setEditQty(String(row.produkt.lagerbestand));
    setEditNote(row.produkt.reestr_note ?? "");
  }

  function cancelEdit() {
    setEditingId(null);
    setRowError(null);
  }

  function saveEdit(id: string) {
    setRowError(null);
    const parsedPurchase = editPurchase.trim() === "" ? null : Number(editPurchase.replace(",", "."));
    const parsedSale = Number(editSale.replace(",", "."));
    const parsedQty = parseInt(editQty, 10);
    const parsedKatId = editKatId ? parseInt(editKatId, 10) : null;

    if (parsedPurchase !== null && (!Number.isFinite(parsedPurchase) || parsedPurchase < 0)) {
      setRowError("Некорректная цена закупки (€)");
      return;
    }
    if (!Number.isFinite(parsedSale) || parsedSale < 0) {
      setRowError("Некорректная цена продажи");
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty < 0) {
      setRowError("Некорректное количество");
      return;
    }

    startRowTransition(async () => {
      const res = await reestrProduktFinanzenSpeichernAction({
        id,
        einkaufspreis: parsedPurchase,
        preis: parsedSale,
        waehrung: editCurrency,
        lagerbestand: parsedQty,
        kategorie_id: parsedKatId,
        reestr_note: editNote.trim() || null,
      });
      if (!res.ok) {
        setRowError(res.fehler ?? "Не удалось сохранить");
        return;
      }

      const katObj = katList.find((k) => k.id === parsedKatId);
      setProdukte((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                einkaufspreis: parsedPurchase,
                preis: parsedSale,
                waehrung: editCurrency,
                lagerbestand: parsedQty,
                kategorie_id: parsedKatId,
                kategorie_name: katObj?.name ?? null,
                reestr_note: editNote.trim() || null,
              }
            : item,
        ),
      );
      setEditingId(null);
    });
  }

  function toggleColumnVisibility(key: ToggleableColKey) {
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      const arr = [...next];
      try {
        window.localStorage.setItem(HIDDEN_COLS_STORAGE_KEY, JSON.stringify(arr));
      } catch { /* ignore */ }
      void reestrPrefsSpeichernAction({ hiddenCols: arr }).catch(() => {});
      return next;
    });
  }

  function showAllColumns() {
    setHiddenCols(new Set());
    try {
      window.localStorage.removeItem(HIDDEN_COLS_STORAGE_KEY);
    } catch { /* ignore */ }
    void reestrPrefsSpeichernAction({ hiddenCols: [] }).catch(() => {});
  }

  const showCol = (key: ToggleableColKey) => !hiddenCols.has(key);
  const visibleColCount = 3 + TOGGLEABLE_COLUMNS.filter((c) => !hiddenCols.has(c.key)).length;

  function persistCustomStatuses(next: string[]) {
    setStatusOptions(next);
    try {
      window.localStorage.setItem(CUSTOM_STATUS_STORAGE_KEY, JSON.stringify(next));
    } catch { /* ignore */ }
  }

  function addCustomStatusOption(raw: string): string | null {
    const clean = raw.trim().slice(0, 60);
    if (!clean) return null;
    if (!statusOptions.includes(clean)) {
      persistCustomStatuses([...statusOptions, clean]);
    }
    return clean;
  }

  function removeCustomStatusOption(val: string) {
    if (val === "yes" || val === "no") return;
    persistCustomStatuses(statusOptions.filter((s) => s !== val));
  }

  function startCellEdit(row: ReestrRow, field: ActiveCellField) {
    setRowError(null);
    setActiveCell({ id: row.produkt.id, field });
    if (field === "name") setCellValue(row.produkt.name);
    else if (field === "name_en") setCellValue(row.produkt.name_en ?? "");
    else if (field === "purchaseEur") setCellValue(row.hasPurchasePrice ? String(row.purchaseEur) : "");
    else if (field === "saleOriginal") setCellValue(String(row.saleOriginal));
    else if (field === "verkauft_am") setCellValue(toDateInputVal(row.produkt.verkauft_am));
  }

  function commitCellEdit(row: ReestrRow, field: ActiveCellField, rawVal: string) {
    setActiveCell(null);
    setRowError(null);
    const id = row.produkt.id;

    if (field === "name") {
      const next = rawVal.trim();
      if (!next || next === row.produkt.name) return;
      const prev = row.produkt.name;
      setProdukte((list) => list.map((it) => (it.id === id ? { ...it, name: next } : it)));
      setSavingCellId(id);
      startRowTransition(async () => {
        const res = await reestrProduktFinanzenSpeichernAction({ id, name: next });
        setSavingCellId(null);
        if (!res.ok) {
          setProdukte((list) => list.map((it) => (it.id === id ? { ...it, name: prev } : it)));
          setRowError(res.fehler ?? "Ошибка сохранения названия");
        }
      });
      return;
    }

    if (field === "name_en") {
      const next = rawVal.trim() || null;
      if (next === (row.produkt.name_en ?? null)) return;
      const prev = row.produkt.name_en;
      setProdukte((list) => list.map((it) => (it.id === id ? { ...it, name_en: next } : it)));
      setSavingCellId(id);
      startRowTransition(async () => {
        const res = await reestrProduktFinanzenSpeichernAction({ id, name_en: next });
        setSavingCellId(null);
        if (!res.ok) {
          setProdukte((list) => list.map((it) => (it.id === id ? { ...it, name_en: prev } : it)));
          setRowError(res.fehler ?? "Ошибка сохранения EN-названия");
        }
      });
      return;
    }

    if (field === "purchaseEur") {
      const next = rawVal.trim() === "" ? null : Number(rawVal.replace(",", "."));
      if (next !== null && (!Number.isFinite(next) || next < 0)) {
        setRowError("Некорректная цена закупки (€)");
        return;
      }
      if (next === row.produkt.einkaufspreis) return;
      const prev = row.produkt.einkaufspreis;
      setProdukte((list) => list.map((it) => (it.id === id ? { ...it, einkaufspreis: next } : it)));
      setSavingCellId(id);
      startRowTransition(async () => {
        const res = await reestrProduktFinanzenSpeichernAction({ id, einkaufspreis: next });
        setSavingCellId(null);
        if (!res.ok) {
          setProdukte((list) => list.map((it) => (it.id === id ? { ...it, einkaufspreis: prev } : it)));
          setRowError(res.fehler ?? "Ошибка сохранения закупки");
        }
      });
      return;
    }

    if (field === "saleOriginal") {
      const next = Number(rawVal.replace(",", "."));
      if (!Number.isFinite(next) || next < 0) {
        setRowError("Некорректная цена продажи");
        return;
      }
      if (next === row.produkt.preis) return;
      const prev = row.produkt.preis;
      setProdukte((list) => list.map((it) => (it.id === id ? { ...it, preis: next } : it)));
      setSavingCellId(id);
      startRowTransition(async () => {
        const res = await reestrProduktFinanzenSpeichernAction({ id, preis: next });
        setSavingCellId(null);
        if (!res.ok) {
          setProdukte((list) => list.map((it) => (it.id === id ? { ...it, preis: prev } : it)));
          setRowError(res.fehler ?? "Ошибка сохранения цены");
        }
      });
      return;
    }

    if (field === "verkauft_am") {
      const next = rawVal.trim() || null;
      const prev = row.produkt.verkauft_am ?? null;
      if (next === toDateInputVal(prev) || (next === null && !prev)) return;
      setProdukte((list) => list.map((it) => (it.id === id ? { ...it, verkauft_am: next } : it)));
      setSavingCellId(id);
      startRowTransition(async () => {
        const res = await reestrProduktFinanzenSpeichernAction({ id, verkauft_am: next });
        setSavingCellId(null);
        if (!res.ok) {
          setProdukte((list) => list.map((it) => (it.id === id ? { ...it, verkauft_am: prev } : it)));
          setRowError(res.fehler ?? "Ошибка сохранения даты продажи");
        }
      });
    }
  }

  function handleQuickCurrencyChange(row: ReestrRow, nextCurr: Waehrung) {
    const id = row.produkt.id;
    const prev = row.produkt.waehrung;
    if (nextCurr === prev) return;
    setRowError(null);
    setProdukte((list) => list.map((it) => (it.id === id ? { ...it, waehrung: nextCurr } : it)));
    setSavingCellId(id);
    startRowTransition(async () => {
      const res = await reestrProduktFinanzenSpeichernAction({ id, waehrung: nextCurr });
      setSavingCellId(null);
      if (!res.ok) {
        setProdukte((list) => list.map((it) => (it.id === id ? { ...it, waehrung: prev } : it)));
        setRowError(res.fehler ?? "Ошибка смены валюты");
      }
    });
  }

  function handleQuickCategoryChange(row: ReestrRow, rawValue: string) {
    const id = row.produkt.id;
    if (rawValue === ADD_OPTION_SENTINEL) {
      const name = typeof window !== "undefined" ? window.prompt("Новая категория:") : null;
      if (!name?.trim()) return;
      setRowError(null);
      setSavingCellId(id);
      startRowTransition(async () => {
        const created = await reestrKategorieAnlegenAction(name.trim());
        if (!created.ok || !created.kategorie) {
          setSavingCellId(null);
          setRowError(created.fehler ?? "Не удалось создать категорию");
          return;
        }
        const newKat = created.kategorie;
        setKatList((prev) => (prev.some((k) => k.id === newKat.id) ? prev : [...prev, newKat]));
        setProdukte((list) =>
          list.map((it) => (it.id === id ? { ...it, kategorie_id: newKat.id, kategorie_name: newKat.name } : it)),
        );
        const res = await reestrProduktFinanzenSpeichernAction({ id, kategorie_id: newKat.id });
        setSavingCellId(null);
        if (!res.ok) setRowError(res.fehler ?? "Ошибка привязки категории");
      });
      return;
    }

    const nextKatId = rawValue ? parseInt(rawValue, 10) : null;
    if (nextKatId === row.produkt.kategorie_id) return;
    const prevId = row.produkt.kategorie_id;
    const prevName = row.produkt.kategorie_name;
    const katObj = katList.find((k) => k.id === nextKatId);
    setRowError(null);
    setProdukte((list) =>
      list.map((it) => (it.id === id ? { ...it, kategorie_id: nextKatId, kategorie_name: katObj?.name ?? null } : it)),
    );
    setSavingCellId(id);
    startRowTransition(async () => {
      const res = await reestrProduktFinanzenSpeichernAction({ id, kategorie_id: nextKatId });
      setSavingCellId(null);
      if (!res.ok) {
        setProdukte((list) =>
          list.map((it) => (it.id === id ? { ...it, kategorie_id: prevId, kategorie_name: prevName } : it)),
        );
        setRowError(res.fehler ?? "Ошибка сохранения категории");
      }
    });
  }

  function handleQuickStatusChange(row: ReestrRow, rawValue: string) {
    const id = row.produkt.id;
    let nextStatus = rawValue;
    if (rawValue === ADD_OPTION_SENTINEL) {
      const custom = typeof window !== "undefined" ? window.prompt("Новое значение для выпадающего списка «Продано / Статус»:") : null;
      const added = custom ? addCustomStatusOption(custom) : null;
      if (!added) return;
      nextStatus = added;
    }

    const lower = nextStatus.toLowerCase();
    const nextVerkauft = lower === "yes" || lower === "да" || lower === "продано" || lower === "продан";
    const nextQty = nextVerkauft ? 0 : Math.max(1, row.produkt.lagerbestand || 1);
    const prevVerkauft = row.produkt.verkauft;
    const prevStatus = row.produkt.reestr_status ?? null;
    const prevQty = row.produkt.lagerbestand;
    const prevSoldAt = row.produkt.verkauft_am ?? null;
    const nextSoldAt = nextVerkauft
      ? (prevSoldAt || new Date().toISOString().slice(0, 10))
      : null;

    setRowError(null);
    setProdukte((list) =>
      list.map((it) =>
        it.id === id
          ? { ...it, verkauft: nextVerkauft, lagerbestand: nextQty, reestr_status: nextStatus, verkauft_am: nextSoldAt }
          : it,
      ),
    );
    setSavingCellId(id);
    startRowTransition(async () => {
      const res = await reestrProduktFinanzenSpeichernAction({
        id,
        verkauft: nextVerkauft,
        lagerbestand: nextQty,
        reestr_status: nextStatus,
      });
      setSavingCellId(null);
      if (!res.ok) {
        setProdukte((list) =>
          list.map((it) =>
            it.id === id
              ? { ...it, verkauft: prevVerkauft, lagerbestand: prevQty, reestr_status: prevStatus, verkauft_am: prevSoldAt }
              : it,
          ),
        );
        setRowError(res.fehler ?? "Ошибка обновления статуса");
      }
    });
  }

  function handleExportCsv() {
    const source = tab === "sklad" ? skladCalc : calc;
    const csv = buildReestrCsv(source);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `galerie-du-temps-${tab}-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* ─── Header & View Switcher ──────────────────────────────────────── */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Склад и финансы · Excel</p>
          <h1 className="list-title">Склад и финансовый реестр</h1>
          <p className="list-sub">
            Все расчёты (COGS, выручка, прибыль, маржа, ROI) и складской учёт связаны с курсом EUR/KZT
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!embeddedInProdukte && (
            <div
              className="inline-flex items-center p-0.5 border"
              style={{
                borderColor: "var(--color-hairline, rgba(0,0,0,0.12))",
                background: "var(--color-paper-warm, #f7f4ef)",
                borderRadius: "var(--radius-vintage, 4px)",
              }}
            >
              <Link
                href={`${base}/produkte`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors"
                style={{ color: "var(--color-ink-mute)" }}
              >
                <List className="w-3.5 h-3.5" /> Список
              </Link>
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                style={{
                  background: "var(--color-paper, #fff)",
                  color: "var(--color-ink)",
                  borderRadius: "var(--radius-vintage, 4px)",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
                }}
              >
                <Table2 className="w-3.5 h-3.5" /> Склад и финансы
              </span>
            </div>
          )}

          {embeddedInProdukte && (
            <>
              <Link href={`${base}/produkte/entwuerfe`} className="btn-line">
                Черновики
              </Link>
              <Link href={`${base}/produkte/neu`} className="btn-line">
                Полная форма
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setColsModalOpen(true)}
            className="btn-line"
            title="Показать или скрыть столбцы таблицы"
          >
            <Columns3 className="w-3.5 h-3.5" /> Столбцы{hiddenCols.size > 0 ? ` (${TOGGLEABLE_COLUMNS.length - hiddenCols.size}/${TOGGLEABLE_COLUMNS.length})` : ""}
          </button>

          <button type="button" onClick={() => setDropdownModalOpen(true)} className="btn-line" title="Настроить выпадающие списки">
            <SlidersHorizontal className="w-3.5 h-3.5" /> Списки
          </button>

          <button type="button" onClick={handleExportCsv} className="btn-line">
            <Download className="w-3.5 h-3.5" /> Экспорт CSV
          </button>

          <Link href={`${base}/produkte/schnell`} className="btn-coral btn-coral-sm">
            <Sparkles className="w-3.5 h-3.5" /> + Быстро + ИИ
          </Link>
        </div>
      </div>

      {/* ─── Kurs-Steuerung (wie Excel B4) + Scope-Umschalter + Filter ───── */}
      <div
        className="p-4 border flex flex-wrap items-end justify-between gap-4"
        style={{
          background: "var(--color-paper, #fff)",
          borderColor: "var(--color-hairline, rgba(0,0,0,0.10))",
          borderRadius: "var(--radius-card, 8px)",
        }}
      >
        {/* Live EUR/KZT Kurs */}
        <div className="flex items-end gap-2 flex-wrap">
          <div>
            <label htmlFor="eur-kzt-rate" className="field-label block mb-1">
              Актуальный курс (1 € = ₸)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="eur-kzt-rate"
                type="number"
                step="0.01"
                min="1"
                value={rateInput}
                onChange={(e) => {
                  setRateInput(e.target.value);
                  setRateFeedback(null);
                }}
                className="field-input w-32 font-mono font-semibold"
              />
              {rateDirty && (
                <>
                  <button
                    type="button"
                    onClick={handleSaveRate}
                    disabled={ratePending}
                    className="btn-coral btn-coral-sm"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${ratePending ? "animate-spin" : ""}`} />
                    Сохранить курс
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRateInput(String(savedRate));
                      setRateFeedback(null);
                    }}
                    className="btn-line"
                    title="Сбросить"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
            {rateFeedback?.ok && (
              <p className="text-xs mt-1" style={{ color: "var(--color-vintage-forest, #2d5a3d)" }}>
                ✓ {rateFeedback.ok}
              </p>
            )}
            {rateFeedback?.err && (
              <p className="text-xs mt-1" style={{ color: "var(--color-coral, #c84b31)" }}>
                {rateFeedback.err}
              </p>
            )}
          </div>
        </div>

        {/* Scope-Filter: Продано / Все / В наличии */}
        <div>
          <p className="field-label mb-1">Выборка расчёта</p>
          <div
            className="inline-flex items-center p-0.5 border"
            style={{
              borderColor: "var(--color-hairline, rgba(0,0,0,0.12))",
              background: "var(--color-paper-warm, #f7f4ef)",
              borderRadius: "var(--radius-vintage, 4px)",
            }}
          >
            {(
              [
                { id: "verkauft" as const, label: `Продано (${counts.verkauft})` },
                { id: "alle" as const, label: `Все (${counts.alle})` },
                { id: "bestand" as const, label: `В наличии (${counts.bestand})` },
              ]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className="px-3 py-1.5 text-xs font-medium transition-colors"
                style={
                  scope === opt.id
                    ? {
                        background: "var(--color-paper, #fff)",
                        color: "var(--color-ink)",
                        borderRadius: "var(--radius-vintage, 4px)",
                        boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
                      }
                    : { color: "var(--color-ink-mute)" }
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Zeitraum-Filter (wie Wochen-/Monatsbericht) */}
        <div>
          <p className="field-label mb-1">Период</p>
          <div
            className="inline-flex items-center p-0.5 border"
            style={{
              borderColor: "var(--color-hairline, rgba(0,0,0,0.12))",
              background: "var(--color-paper-warm, #f7f4ef)",
              borderRadius: "var(--radius-vintage, 4px)",
            }}
          >
            {(
              [
                { id: "all" as const, label: "Всё время" },
                { id: "7d" as const, label: "7 дней" },
                { id: "30d" as const, label: "30 дней" },
                { id: "month" as const, label: "Этот месяц" },
              ]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className="px-2.5 py-1.5 text-xs font-medium transition-colors"
                style={
                  period === opt.id
                    ? {
                        background: "var(--color-paper, #fff)",
                        color: "var(--color-ink)",
                        borderRadius: "var(--radius-vintage, 4px)",
                        boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
                      }
                    : { color: "var(--color-ink-mute)" }
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Suche, Filter & Sortierung */}
        <div className="w-full pt-3 mt-1 border-t flex flex-wrap items-center gap-2" style={{ borderColor: "var(--color-hairline, rgba(0,0,0,0.08))" }}>
          <div className="relative flex-1 min-w-48 max-w-xs">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none"
              style={{ color: "var(--color-ink-mute)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск (название, GDT000...)"
              className="field-input w-full"
              style={{ paddingLeft: 34 }}
            />
          </div>

          <select
            value={selectedKat}
            onChange={(e) => setSelectedKat(e.target.value)}
            className="field-input text-xs"
            aria-label="Фильтр по категории"
          >
            <option value="">Все категории</option>
            {filterKategorien.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>

          <select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value as "" | Waehrung)}
            className="field-input text-xs"
            aria-label="Фильтр по валюте"
          >
            <option value="">Все валюты</option>
            <option value="KZT">KZT (₸)</option>
            <option value="EUR">EUR (€)</option>
            <option value="USD">USD ($)</option>
            <option value="RUB">RUB (₽)</option>
          </select>

          <select
            value={purchaseFilter}
            onChange={(e) => setPurchaseFilter(e.target.value as PurchaseFilter)}
            className="field-input text-xs"
            aria-label="Фильтр по закупке"
          >
            <option value="">Закупка: все</option>
            <option value="with">С закупкой</option>
            <option value="missing">Без закупки (—)</option>
            <option value="zero">Закупка = 0 €</option>
          </select>

          <select
            value={profitFilter}
            onChange={(e) => setProfitFilter(e.target.value as ProfitFilter)}
            className="field-input text-xs"
            aria-label="Фильтр по прибыли"
          >
            <option value="">Прибыль: все</option>
            <option value="positive">Прибыльные (&gt; 0)</option>
            <option value="nonpositive">Убыток / 0 (≤ 0)</option>
          </select>

          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value as LocationFilter)}
            className="field-input text-xs"
            aria-label="Фильтр по локации"
          >
            <option value="">Локация: все</option>
            <option value="almaty">Алматы</option>
            <option value="austria">Австрия / Европа</option>
          </select>

          <div className="inline-flex items-center gap-1 ml-auto">
            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as TableSortKey)}
              className="field-input text-xs"
              aria-label="Сортировка"
            >
              <option value="artikel_code">Сорт.: Артикул (GDT)</option>
              <option value="name">Сорт.: Товар (RU)</option>
              <option value="kategorie">Сорт.: Категория</option>
              <option value="purchaseEur">Сорт.: Закупка (€)</option>
              <option value="saleEur">Сорт.: Продажа (€)</option>
              <option value="profitEur">Сорт.: Прибыль (€)</option>
              <option value="margin">Сорт.: Маржа (%)</option>
              <option value="roi">Сорт.: ROI (%)</option>
              <option value="verkauft">Сорт.: Продано</option>
              <option value="erstellt_am">Сорт.: Дата добавления</option>
              <option value="verkauft_am">Сорт.: Дата продажи</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
              className="btn-line px-2.5"
              title={sortDir === "asc" ? "По возрастанию" : "По убыванию"}
              aria-label="Направление сортировки"
            >
              {sortDir === "asc" ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
            </button>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="btn-line px-2.5 text-xs"
                title="Сбросить все фильтры"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Сбросить ({activeFiltersCount})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ─── 6 Live-KPI-Karten (wie Excel «КЛЮЧЕВЫЕ ПОКАЗАТЕЛИ») ────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="kpi">
          <p className="kpi-label">Позиций</p>
          <p className="kpi-value">{calc.totals.count}</p>
          <p className="list-sub">
            {scope === "verkauft"
              ? "продано в выборке"
              : `${calc.totals.soldCount} прод. · ${calc.totals.inStockCount} на складе`}
          </p>
        </div>

        <div className="kpi">
          <p className="kpi-label">Закупка (COGS)</p>
          <p className="kpi-value">{fmtEur(calc.totals.purchaseEur)}</p>
          <p className="list-sub">{fmtKzt(calc.totals.purchaseKzt)} · 100% EUR</p>
        </div>

        <div className="kpi">
          <p className="kpi-label">Выручка</p>
          <p className="kpi-value">{fmtEur(calc.totals.saleEur)}</p>
          <p className="list-sub truncate" title={formatNativeRevenue(calc.totals.nativeRevenue)}>
            {fmtKzt(calc.totals.saleKzt)}
          </p>
        </div>

        <div className="kpi" style={{ borderColor: "rgba(45, 90, 61, 0.30)" }}>
          <p className="kpi-label">Чистая прибыль</p>
          <p
            className="kpi-value"
            style={{
              color:
                calc.totals.profitEur >= 0
                  ? "var(--color-vintage-forest, #2d5a3d)"
                  : "var(--color-coral, #c84b31)",
            }}
          >
            {fmtEur(calc.totals.profitEur)}
          </p>
          <p className="list-sub">{fmtKzt(calc.totals.profitKzt)}</p>
        </div>

        <div className="kpi">
          <p className="kpi-label">Валовая маржа</p>
          <p className="kpi-value">{fmtPct(calc.totals.margin)}</p>
          <p className="list-sub">Прибыль ÷ Выручка</p>
        </div>

        <div className="kpi">
          <p className="kpi-label">Окупаемость (ROI)</p>
          <p className="kpi-value">{fmtPct(calc.totals.roi)}</p>
          <p className="list-sub">
            {calc.totals.profitPerEur !== null
              ? `${calc.totals.profitPerEur.toFixed(2)} € на 1 € закупки`
              : "Прибыль ÷ Закупка"}
          </p>
        </div>
      </div>

      {/* ─── 4 Excel-Tabs ────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 flex-wrap border-b pb-2" style={{ borderColor: "var(--color-hairline, rgba(0,0,0,0.10))" }}>
        {(
          [
            { id: "reestr" as const, label: `Полный реестр (${calc.totals.count})`, icon: Table2 },
            { id: "svodka" as const, label: `Сводка и категории (${calc.categories.length})`, icon: BarChart3 },
            { id: "rating" as const, label: "Рейтинг прибыли и ROI", icon: Trophy },
            { id: "sklad" as const, label: `Складской учёт (${skladCalc.totals.count})`, icon: Warehouse },
            ...(inventoryMeta
              ? [{ id: "locations" as const, label: `Локации и резервы (${inventoryMeta.locations.length})`, icon: MapPin }]
              : []),
          ]
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium transition-colors ${
                active ? "btn-coral btn-coral-sm" : "btn-line"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {rowError && (
        <div
          className="px-4 py-2.5 text-sm border"
          style={{
            background: "rgba(232, 112, 58, 0.08)",
            borderColor: "rgba(232, 112, 58, 0.35)",
            color: "var(--color-coral, #c84b31)",
            borderRadius: "var(--radius-vintage, 4px)",
          }}
        >
          {rowError}
        </div>
      )}

      {/* ─── TAB 1: ПОЛНЫЙ РЕЕСТР ────────────────────────────────────────── */}
      {tab === "reestr" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2 text-xs" style={{ color: "var(--color-ink-mute)" }}>
            <span>
              {calc.rows.length > 0
                ? `Показаны ${pageStart + 1}–${Math.min(pageStart + pageSize, calc.rows.length)} из ${calc.rows.length} · `
                : ""}
              {formatNativeRevenue(calc.totals.nativeRevenue)}
            </span>
            <span>Кликните прямо в любую ячейку (название, категория, закупка €, цена, валюта, продано, дата продажи), чтобы изменить значение</span>
          </div>

          <div
            ref={tableScrollRef}
            className="overflow-auto max-h-[72vh] border relative"
            style={{ borderColor: "#D9CFC3", borderRadius: "var(--radius-card, 8px)", background: "#FFFFFF" }}
          >
            <table className="w-full border-separate border-spacing-0 text-[12px] font-sans whitespace-nowrap">
              <thead className="sticky top-0 z-20 shadow-sm">
                {/* Excel-Zeile 5: ИТОГО-Summenzeile ganz oben in Pfirsich (#FDE4CF) */}
                <tr style={{ background: "#FDE4CF", color: "#2C1E14", fontWeight: 700, borderBottom: "2px solid #5C3A21" }}>
                  <td
                    className={`sticky left-0 z-30 w-9 min-w-[36px] max-w-[36px] px-1.5 py-2 text-center border-r ${!showCol("artikel") ? "shadow-[2px_0_4px_rgba(0,0,0,0.08)]" : ""}`}
                    style={{ borderColor: "#E6C9B0", background: "#FDE4CF" }}
                  >
                    Σ
                  </td>
                  {showCol("artikel") && (
                    <td
                      className="sticky left-[36px] z-30 px-2 py-2 border-r shadow-[2px_0_4px_rgba(0,0,0,0.08)]"
                      style={{ borderColor: "#E6C9B0", background: "#FDE4CF" }}
                    >
                      —
                    </td>
                  )}
                  {showCol("photo") && <td className="px-2 py-2 border-r" style={{ borderColor: "#E6C9B0" }} />}
                  <td className="px-2.5 py-2 border-r" style={{ borderColor: "#E6C9B0" }}>
                    ИТОГО ПО ВСЕМ ПОЗИЦИЯМ ({calc.totals.count})
                  </td>
                  {showCol("name_en") && (
                    <td className="px-2.5 py-2 border-r" style={{ borderColor: "#E6C9B0" }}>
                      TOTAL ({calc.totals.count} ITEMS)
                    </td>
                  )}
                  {showCol("kategorie") && <td className="px-2 py-2 border-r" style={{ borderColor: "#E6C9B0" }} />}
                  {showCol("purchase_eur") && <td className="px-2 py-2 text-right border-r" style={{ borderColor: "#E6C9B0" }}>{fmtEur(calc.totals.purchaseEur)}</td>}
                  {showCol("purchase_kzt") && <td className="px-2 py-2 text-right border-r" style={{ borderColor: "#E6C9B0" }}>{fmtKzt(calc.totals.purchaseKzt)}</td>}
                  {showCol("sale_orig") && <td className="px-2 py-2 border-r" style={{ borderColor: "#E6C9B0" }} />}
                  {showCol("sale_curr") && <td className="px-2 py-2 border-r" style={{ borderColor: "#E6C9B0" }} />}
                  {showCol("sale_eur") && <td className="px-2 py-2 text-right border-r" style={{ borderColor: "#E6C9B0" }}>{fmtEur(calc.totals.saleEur)}</td>}
                  {showCol("sale_kzt") && <td className="px-2 py-2 text-right border-r" style={{ borderColor: "#E6C9B0" }}>{fmtKzt(calc.totals.saleKzt)}</td>}
                  {showCol("profit_eur") && <td className="px-2 py-2 text-right border-r" style={{ borderColor: "#E6C9B0" }}>{fmtEur(calc.totals.profitEur)}</td>}
                  {showCol("profit_kzt") && <td className="px-2 py-2 text-right border-r" style={{ borderColor: "#E6C9B0" }}>{fmtKzt(calc.totals.profitKzt)}</td>}
                  {showCol("profit_share") && <td className="px-2 py-2 text-right border-r" style={{ borderColor: "#E6C9B0" }}>100,0%</td>}
                  {showCol("margin") && <td className="px-2 py-2 text-right border-r" style={{ borderColor: "#E6C9B0" }}>{fmtPct(calc.totals.margin)}</td>}
                  {showCol("roi") && <td className="px-2 py-2 text-right border-r" style={{ borderColor: "#E6C9B0" }}>{fmtPct(calc.totals.roi)}</td>}
                  {showCol("profit_per_eur") && (
                    <td className="px-2 py-2 text-right border-r" style={{ borderColor: "#E6C9B0" }}>
                      {calc.totals.profitPerEur !== null ? calc.totals.profitPerEur.toFixed(2).replace(".", ",") : "—"}
                    </td>
                  )}
                  <td
                    colSpan={(showCol("sold") ? 1 : 0) + (showCol("created_at") ? 1 : 0) + (showCol("sold_at") ? 1 : 0) + 1}
                    className="px-2 py-2 text-center text-[11px] font-medium"
                  >
                    1 € = {liveRate} ₸
                  </td>
                </tr>

                {/* Excel-Zeile 7: Dunkelbrauner Tabellenkopf (#5C3A21) mit klickbarer Sortierung */}
                <tr style={{ background: "#5C3A21", color: "#FFFFFF" }}>
                  <th
                    className={`sticky left-0 z-30 w-9 min-w-[36px] max-w-[36px] px-1.5 py-2 text-center font-semibold border-r ${!showCol("artikel") ? "shadow-[2px_0_4px_rgba(0,0,0,0.18)]" : ""}`}
                    style={{ borderColor: "#744D31", background: "#5C3A21" }}
                  >
                    №
                  </th>
                  {showCol("artikel") && (
                    <th
                      className="sticky left-[36px] z-30 px-2 py-2 text-left font-semibold border-r cursor-pointer select-none shadow-[2px_0_4px_rgba(0,0,0,0.18)]"
                      style={{ borderColor: "#744D31", background: "#5C3A21" }}
                      onClick={() => toggleSort("artikel_code")}
                    >
                      Artikelnummer{renderSortIcon("artikel_code")}
                    </th>
                  )}
                  {showCol("photo") && (
                    <th className="px-2 py-2 text-center font-semibold border-r" style={{ borderColor: "#744D31" }}>
                      Фото
                    </th>
                  )}
                  <th className="px-2.5 py-2 text-left font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("name")}>
                    Товар (RU){renderSortIcon("name")}
                  </th>
                  {showCol("name_en") && (
                    <th className="px-2.5 py-2 text-left font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("name_en")}>
                      Product (EN){renderSortIcon("name_en")}
                    </th>
                  )}
                  {showCol("kategorie") && (
                    <th className="px-2 py-2 text-left font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("kategorie")}>
                      Категория{renderSortIcon("kategorie")}
                    </th>
                  )}
                  {showCol("purchase_eur") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("purchaseEur")}>
                      Закупка (€){renderSortIcon("purchaseEur")}
                    </th>
                  )}
                  {showCol("purchase_kzt") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("purchaseEur")}>
                      Закупка (₸){renderSortIcon("purchaseEur")}
                    </th>
                  )}
                  {showCol("sale_orig") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("saleOriginal")}>
                      Цена продажи (исх.){renderSortIcon("saleOriginal")}
                    </th>
                  )}
                  {showCol("sale_curr") && (
                    <th className="px-2 py-2 text-center font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("saleCurrency")}>
                      Валюта продажи{renderSortIcon("saleCurrency")}
                    </th>
                  )}
                  {showCol("sale_eur") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("saleEur")}>
                      Продажа (€){renderSortIcon("saleEur")}
                    </th>
                  )}
                  {showCol("sale_kzt") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("saleEur")}>
                      Продажа (₸){renderSortIcon("saleEur")}
                    </th>
                  )}
                  {showCol("profit_eur") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("profitEur")}>
                      Прибыль (€){renderSortIcon("profitEur")}
                    </th>
                  )}
                  {showCol("profit_kzt") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("profitEur")}>
                      Прибыль (₸){renderSortIcon("profitEur")}
                    </th>
                  )}
                  {showCol("profit_share") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("profitShare")}>
                      Доля в прибыли (%){renderSortIcon("profitShare")}
                    </th>
                  )}
                  {showCol("margin") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("margin")}>
                      Маржа (%){renderSortIcon("margin")}
                    </th>
                  )}
                  {showCol("roi") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("roi")}>
                      ROI (%){renderSortIcon("roi")}
                    </th>
                  )}
                  {showCol("profit_per_eur") && (
                    <th className="px-2 py-2 text-right font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("profitPerEur")}>
                      Прибыль на 1 € закупки{renderSortIcon("profitPerEur")}
                    </th>
                  )}
                  {showCol("sold") && (
                    <th className="px-2 py-2 text-center font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("verkauft")}>
                      Продано{renderSortIcon("verkauft")}
                    </th>
                  )}
                  {showCol("created_at") && (
                    <th className="px-2 py-2 text-center font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("erstellt_am")}>
                      Дата добавления{renderSortIcon("erstellt_am")}
                    </th>
                  )}
                  {showCol("sold_at") && (
                    <th className="px-2 py-2 text-center font-semibold border-r cursor-pointer select-none hover:bg-white/10" style={{ borderColor: "#744D31" }} onClick={() => toggleSort("verkauft_am")}>
                      Дата продажи{renderSortIcon("verkauft_am")}
                    </th>
                  )}
                  <th className="px-2 py-2 text-center font-semibold">Ред.</th>
                </tr>
              </thead>
              <tbody>
                {calc.rows.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColCount} className="text-center py-10" style={{ color: "#8A7F74" }}>
                      Нет товаров по выбранным фильтрам
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((row, idx) => {
                    const isEditing = editingId === row.produkt.id;
                    const isSavingRow = savingCellId === row.produkt.id;
                    const isMissingPurchase = !row.hasPurchasePrice || row.purchaseEur <= 0;
                    const rowBg = isMissingPurchase
                      ? "#F4CCCC"
                      : idx % 2 === 1
                        ? "#FAF7F2"
                        : "#FFFFFF";
                    const cellBorder = "1px solid #EAE2D6";
                    const currentStatusVal = row.produkt.reestr_status?.trim() || (row.produkt.verkauft ? "yes" : "no");
                    const isCell = (f: ActiveCellField) => activeCell?.id === row.produkt.id && activeCell.field === f;
                    return (
                      <tr
                        key={row.produkt.id}
                        style={{
                          background: rowBg,
                          color: "#231F1C",
                          opacity: (rowPending && isEditing) || isSavingRow ? 0.6 : 1,
                          borderBottom: cellBorder,
                        }}
                      >
                        <td
                          className={`sticky left-0 z-10 w-9 min-w-[36px] max-w-[36px] px-1.5 py-1.5 text-center font-mono text-[11px] ${!showCol("artikel") ? "shadow-[2px_0_4px_rgba(0,0,0,0.08)]" : ""}`}
                          style={{ borderRight: cellBorder, color: "#6E6359", background: rowBg }}
                        >
                          {row.index}
                        </td>
                        {showCol("artikel") && (
                          <td
                            className="sticky left-[36px] z-10 px-2 py-1.5 font-mono text-[11px] font-medium shadow-[2px_0_4px_rgba(0,0,0,0.08)]"
                            style={{ borderRight: cellBorder, color: "#5C3A21", background: rowBg }}
                          >
                            {row.produkt.artikel_code ?? "—"}
                          </td>
                        )}
                        {/* Spalte C: Produktbild mit Klick-Zoom */}
                        {showCol("photo") && (
                          <td className="px-1.5 py-1 text-center" style={{ borderRight: cellBorder }}>
                            {row.produkt.hauptbild_url ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setZoomItem({
                                    url: row.produkt.hauptbild_url!,
                                    name: row.produkt.name,
                                    artikel_code: row.produkt.artikel_code,
                                    id: row.produkt.id,
                                    priceLabel: fmtNative(row.saleOriginal, row.saleCurrency),
                                  })
                                }
                                className="group relative inline-flex w-9 h-9 overflow-hidden rounded border align-middle cursor-zoom-in"
                                style={{ borderColor: "#D9CFC3", background: "#F7F3EB" }}
                                title="Нажмите, чтобы увеличить фото"
                                aria-label={`Увеличить фото: ${row.produkt.name}`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={row.produkt.hauptbild_url}
                                  alt={row.produkt.name}
                                  loading="lazy"
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                                  <ZoomIn className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                </span>
                              </button>
                            ) : (
                              <span
                                className="inline-flex w-9 h-9 items-center justify-center rounded border align-middle"
                                style={{ borderColor: "#EAE2D6", background: "#F7F3EB", color: "#B8ADA0" }}
                                title="Нет фото"
                              >
                                <ImageIcon className="w-4 h-4" />
                              </span>
                            )}
                          </td>
                        )}

                        {/* Товар (RU) — Klick bearbeitet direkt in der Zelle */}
                        <td
                          className="px-2.5 py-1.5 max-w-[240px] cursor-text hover:bg-amber-50/70"
                          style={{ borderRight: cellBorder }}
                          onClick={() => { if (!isCell("name")) startCellEdit(row, "name"); }}
                          title="Кликните, чтобы изменить название"
                        >
                          {isCell("name") ? (
                            <input
                              type="text"
                              autoFocus
                              value={cellValue}
                              onChange={(e) => setCellValue(e.target.value)}
                              onBlur={() => commitCellEdit(row, "name", cellValue)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitCellEdit(row, "name", cellValue);
                                if (e.key === "Escape") setActiveCell(null);
                              }}
                              className="w-full px-1.5 py-0.5 text-xs bg-white border rounded outline-none"
                              style={{ borderColor: "#5C3A21" }}
                            />
                          ) : (
                            <span className="block truncate font-medium">{row.produkt.name}</span>
                          )}
                        </td>

                        {/* Product (EN) — Klick bearbeitet direkt in der Zelle */}
                        {showCol("name_en") && (
                          <td
                            className="px-2.5 py-1.5 max-w-[220px] cursor-text hover:bg-amber-50/70"
                            style={{ borderRight: cellBorder, color: "#4A413A" }}
                            onClick={() => { if (!isCell("name_en")) startCellEdit(row, "name_en"); }}
                            title="Кликните, чтобы изменить EN-название"
                          >
                            {isCell("name_en") ? (
                              <input
                                type="text"
                                autoFocus
                                value={cellValue}
                                onChange={(e) => setCellValue(e.target.value)}
                                onBlur={() => commitCellEdit(row, "name_en", cellValue)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") commitCellEdit(row, "name_en", cellValue);
                                  if (e.key === "Escape") setActiveCell(null);
                                }}
                                className="w-full px-1.5 py-0.5 text-xs bg-white border rounded outline-none"
                                style={{ borderColor: "#5C3A21" }}
                              />
                            ) : (
                              <span className="block truncate">{row.produkt.name_en || <span className="opacity-30">—</span>}</span>
                            )}
                          </td>
                        )}

                        {/* Категория — direktes Excel-Dropdown + "+ Новая категория..." */}
                        {showCol("kategorie") && (
                          <td className="px-1.5 py-1" style={{ borderRight: cellBorder, color: "#4A413A" }}>
                            <select
                              value={row.produkt.kategorie_id ? String(row.produkt.kategorie_id) : ""}
                              onChange={(e) => handleQuickCategoryChange(row, e.target.value)}
                              aria-label={`Категория: ${row.produkt.name}`}
                              className="w-full min-w-[140px] px-1.5 py-1 text-[12px] bg-transparent hover:bg-amber-50/80 focus:bg-white rounded cursor-pointer outline-none"
                              style={{ color: "#3A322C" }}
                            >
                              <option value="">— Без категории —</option>
                              {katList.map((k) => (
                                <option key={k.id} value={k.id}>
                                  {k.name}
                                </option>
                              ))}
                              <option value={ADD_OPTION_SENTINEL}>+ Добавить категорию…</option>
                            </select>
                          </td>
                        )}

                        {/* Закупка (€) — Klick bearbeitet direkt in der Zelle */}
                        {showCol("purchase_eur") && (
                          <td
                            className="px-2 py-1.5 text-right font-mono cursor-text hover:bg-amber-50/70"
                            style={{ borderRight: cellBorder }}
                            onClick={() => { if (!isEditing && !isCell("purchaseEur")) startCellEdit(row, "purchaseEur"); }}
                            title="Кликните, чтобы изменить закупку (€)"
                          >
                            {isEditing ? (
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={editPurchase}
                                onChange={(e) => setEditPurchase(e.target.value)}
                                className="field-input py-0.5 px-1.5 text-xs w-20 text-right font-mono"
                                placeholder="0"
                                aria-label="Закупка в евро"
                              />
                            ) : isCell("purchaseEur") ? (
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                autoFocus
                                value={cellValue}
                                onChange={(e) => setCellValue(e.target.value)}
                                onBlur={() => commitCellEdit(row, "purchaseEur", cellValue)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") commitCellEdit(row, "purchaseEur", cellValue);
                                  if (e.key === "Escape") setActiveCell(null);
                                }}
                                className="w-20 px-1.5 py-0.5 text-xs text-right font-mono bg-white border rounded outline-none"
                                style={{ borderColor: "#5C3A21" }}
                              />
                            ) : row.hasPurchasePrice ? (
                              fmtEur(row.purchaseEur)
                            ) : (
                              <span style={{ color: "#C84B31" }}>—</span>
                            )}
                          </td>
                        )}

                        {/* Закупка (₸) */}
                        {showCol("purchase_kzt") && (
                          <td className="px-2 py-1.5 text-right font-mono" style={{ borderRight: cellBorder, color: "#5C524A" }}>
                            {fmtKzt(row.purchaseKzt)}
                          </td>
                        )}

                        {/* Цена продажи (исх.) — Klick bearbeitet direkt in der Zelle */}
                        {showCol("sale_orig") && (
                          <td
                            className="px-2 py-1.5 text-right font-mono font-medium cursor-text hover:bg-amber-50/70"
                            style={{ borderRight: cellBorder }}
                            onClick={() => { if (!isEditing && !isCell("saleOriginal")) startCellEdit(row, "saleOriginal"); }}
                            title="Кликните, чтобы изменить цену продажи"
                          >
                            {isEditing ? (
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={editSale}
                                onChange={(e) => setEditSale(e.target.value)}
                                className="field-input py-0.5 px-1.5 text-xs w-24 text-right font-mono"
                                aria-label="Цена продажи"
                              />
                            ) : isCell("saleOriginal") ? (
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                autoFocus
                                value={cellValue}
                                onChange={(e) => setCellValue(e.target.value)}
                                onBlur={() => commitCellEdit(row, "saleOriginal", cellValue)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") commitCellEdit(row, "saleOriginal", cellValue);
                                  if (e.key === "Escape") setActiveCell(null);
                                }}
                                className="w-24 px-1.5 py-0.5 text-xs text-right font-mono bg-white border rounded outline-none"
                                style={{ borderColor: "#5C3A21" }}
                              />
                            ) : (
                              row.saleOriginal.toLocaleString("ru-RU", {
                                minimumFractionDigits: row.saleCurrency === "KZT" ? 0 : row.saleOriginal % 1 === 0 ? 0 : 2,
                                maximumFractionDigits: row.saleCurrency === "KZT" ? 0 : 2,
                              })
                            )}
                          </td>
                        )}

                        {/* Валюта продажи — direktes Excel-Dropdown */}
                        {showCol("sale_curr") && (
                          <td className="px-1 py-1 text-center font-mono text-[11px]" style={{ borderRight: cellBorder }}>
                            <select
                              value={row.saleCurrency}
                              onChange={(e) => handleQuickCurrencyChange(row, e.target.value as Waehrung)}
                              aria-label={`Валюта продажи: ${row.produkt.name}`}
                              className="px-1.5 py-1 text-[11px] font-mono bg-transparent hover:bg-amber-50/80 focus:bg-white rounded cursor-pointer outline-none"
                            >
                              <option value="KZT">KZT</option>
                              <option value="EUR">EUR</option>
                              <option value="USD">USD</option>
                              <option value="RUB">RUB</option>
                            </select>
                          </td>
                        )}

                        {/* Продажа (€) & (₸) */}
                        {showCol("sale_eur") && <td className="px-2 py-1.5 text-right font-mono" style={{ borderRight: cellBorder }}>{fmtEur(row.saleEur)}</td>}
                        {showCol("sale_kzt") && <td className="px-2 py-1.5 text-right font-mono" style={{ borderRight: cellBorder, color: "#5C524A" }}>{fmtKzt(row.saleKzt)}</td>}

                        {/* Прибыль (€) & (₸) */}
                        {showCol("profit_eur") && (
                          <td
                            className="px-2 py-1.5 text-right font-mono font-semibold"
                            style={{
                              borderRight: cellBorder,
                              color: row.profitEur >= 0 ? "#205B3A" : "#B42318",
                            }}
                          >
                            {fmtEur(row.profitEur)}
                          </td>
                        )}
                        {showCol("profit_kzt") && (
                          <td className="px-2 py-1.5 text-right font-mono" style={{ borderRight: cellBorder, color: "#5C524A" }}>
                            {fmtKzt(row.profitKzt)}
                          </td>
                        )}

                        {/* Доля / Маржа / ROI / На 1 € */}
                        {showCol("profit_share") && <td className="px-2 py-1.5 text-right font-mono" style={{ borderRight: cellBorder }}>{fmtPct(row.profitShare, 1)}</td>}
                        {showCol("margin") && <td className="px-2 py-1.5 text-right font-mono" style={{ borderRight: cellBorder }}>{fmtPct(row.margin, 1)}</td>}
                        {showCol("roi") && <td className="px-2 py-1.5 text-right font-mono font-medium" style={{ borderRight: cellBorder }}>{fmtPct(row.roi, 1)}</td>}
                        {showCol("profit_per_eur") && (
                          <td className="px-2 py-1.5 text-right font-mono" style={{ borderRight: cellBorder }}>
                            {row.profitPerEur !== null ? row.profitPerEur.toFixed(2).replace(".", ",") : "—"}
                          </td>
                        )}

                        {/* Продано — direktes Excel-Dropdown (yes / no / eigene Werte + "+ Добавить...") */}
                        {showCol("sold") && (
                          <td className="px-1 py-1 text-center" style={{ borderRight: cellBorder }}>
                            <select
                              value={currentStatusVal}
                              onChange={(e) => handleQuickStatusChange(row, e.target.value)}
                              aria-label={`Продано: ${row.produkt.name}`}
                              className="px-1.5 py-1 text-[12px] font-medium bg-transparent hover:bg-amber-50/80 focus:bg-white rounded cursor-pointer outline-none"
                              style={{
                                color:
                                  currentStatusVal.toLowerCase() === "yes"
                                    ? "#205B3A"
                                    : currentStatusVal.toLowerCase() === "no"
                                      ? "#8A7F74"
                                      : "#B45309",
                              }}
                            >
                              {!statusOptions.includes(currentStatusVal) && (
                                <option value={currentStatusVal}>{currentStatusVal}</option>
                              )}
                              {statusOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                              <option value={ADD_OPTION_SENTINEL}>+ Добавить значение…</option>
                            </select>
                          </td>
                        )}

                        {/* Дата добавления */}
                        {showCol("created_at") && (
                          <td
                            className="px-2 py-1.5 text-center font-mono text-[11px] whitespace-nowrap"
                            style={{ borderRight: cellBorder, color: "#6E6359" }}
                          >
                            {fmtShortDate(row.produkt.erstellt_am)}
                          </td>
                        )}

                        {/* Дата продажи — клик открывает выбор даты */}
                        {showCol("sold_at") && (
                          <td
                            className="px-2 py-1.5 text-center font-mono text-[11px] whitespace-nowrap cursor-pointer hover:bg-amber-50/70"
                            style={{ borderRight: cellBorder, color: row.produkt.verkauft_am ? "#205B3A" : "#8A7F74" }}
                            onClick={() => { if (!isCell("verkauft_am")) startCellEdit(row, "verkauft_am"); }}
                            title="Кликните, чтобы указать или изменить дату продажи"
                          >
                            {isCell("verkauft_am") ? (
                              <input
                                type="date"
                                autoFocus
                                value={cellValue}
                                onChange={(e) => setCellValue(e.target.value)}
                                onBlur={() => commitCellEdit(row, "verkauft_am", cellValue)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") commitCellEdit(row, "verkauft_am", cellValue);
                                  if (e.key === "Escape") setActiveCell(null);
                                }}
                                aria-label={`Дата продажи: ${row.produkt.name}`}
                                className="px-1 py-0.5 text-[11px] bg-white border rounded outline-none"
                                style={{ borderColor: "#5C3A21", color: "#231F1C" }}
                              />
                            ) : (
                              <span>{fmtShortDate(row.produkt.verkauft_am)}</span>
                            )}
                          </td>
                        )}

                        {/* Inline-Edit Aktionen */}
                        <td className="px-1.5 py-1 text-center">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => saveEdit(row.produkt.id)}
                                disabled={rowPending}
                                className="p-1 rounded hover:bg-black/5"
                                title="Сохранить"
                                style={{ color: "#205B3A" }}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                disabled={rowPending}
                                className="p-1 rounded hover:bg-black/5"
                                title="Отменить"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                className="p-1 rounded hover:bg-black/5"
                                title="Изменить закупку / цену"
                                style={{ color: "#6E6359" }}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <Link
                                href={`${base}/produkte/${row.produkt.id}`}
                                className="p-1 rounded hover:bg-black/5"
                                title="Открыть карточку товара"
                                style={{ color: "#6E6359" }}
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {calc.rows.length > 0 && (
            <div
              className="flex items-center justify-between flex-wrap gap-2 pt-1 text-xs"
              style={{ color: "var(--color-ink-mute)" }}
              aria-label="Навигация по страницам"
            >
              <div className="inline-flex items-center gap-2 flex-wrap">
                <span>
                  Страница {safePage} из {totalPages} (всего {calc.rows.length})
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>Показывать:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => handlePageSizeChange(Number(e.target.value) as PageSizeOption)}
                    aria-label="Количество товаров на странице"
                    className="field-input py-1 px-2 text-xs h-7"
                  >
                    {PAGE_SIZE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {totalPages > 1 && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => goToPage(safePage - 1)}
                    disabled={safePage <= 1}
                    className="btn-line px-2.5 py-1 text-xs disabled:opacity-40"
                  >
                    ← Назад
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => goToPage(pNum)}
                      className="px-2.5 py-1 text-xs font-medium rounded border transition-colors"
                      style={
                        pNum === safePage
                          ? { background: "#5C3A21", color: "#FFFFFF", borderColor: "#5C3A21" }
                          : { background: "#FFFFFF", color: "#231F1C", borderColor: "#D9CFC3" }
                      }
                      aria-current={pNum === safePage ? "page" : undefined}
                    >
                      {pNum}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => goToPage(safePage + 1)}
                    disabled={safePage >= totalPages}
                    className="btn-line px-2.5 py-1 text-xs disabled:opacity-40"
                  >
                    Вперёд →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 2: СВОДКА И КАТЕГОРИИ (wie Sheet 1 im Excel) ────────────── */}
      {tab === "svodka" && (
        <div className="space-y-6">
          {/* Ключевые показатели als Tabelle (wie Excel) */}
          <div className="data-table-wrap">
            <div className="px-5 py-3.5 border-b" style={{ borderColor: "var(--color-hairline, rgba(0,0,0,0.08))" }}>
              <h2 className="font-serif text-lg">Ключевые показатели</h2>
              <p className="text-xs muted">Курс пересчёта: 1 € = {liveRate} ₸</p>
            </div>
            <div className="data-table-scroll">
              <table className="data-table text-sm">
                <thead>
                  <tr>
                    <th>Показатель</th>
                    <th className="num">Евро (€)</th>
                    <th className="num">Тенге (₸)</th>
                    <th>Примечание</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="strong">Количество позиций</td>
                    <td className="num strong">{calc.totals.count}</td>
                    <td className="num muted">—</td>
                    <td className="muted">
                      С указанной закупкой: {calc.totals.withPurchasePriceCount} из {calc.totals.count}
                    </td>
                  </tr>
                  <tr>
                    <td className="strong">Общие затраты на закупку (COGS)</td>
                    <td className="num">{fmtEur(calc.totals.purchaseEur)}</td>
                    <td className="num muted">{fmtKzt(calc.totals.purchaseKzt, 2)}</td>
                    <td className="muted">100% закуплено в EUR</td>
                  </tr>
                  <tr>
                    <td className="strong">Общий объём продаж (выручка)</td>
                    <td className="num">{fmtEur(calc.totals.saleEur)}</td>
                    <td className="num muted">{fmtKzt(calc.totals.saleKzt, 2)}</td>
                    <td className="muted">{formatNativeRevenue(calc.totals.nativeRevenue)}</td>
                  </tr>
                  <tr>
                    <td className="strong">Чистая прибыль</td>
                    <td
                      className="num strong"
                      style={{
                        color:
                          calc.totals.profitEur >= 0
                            ? "var(--color-vintage-forest, #2d5a3d)"
                            : "var(--color-coral, #c84b31)",
                      }}
                    >
                      {fmtEur(calc.totals.profitEur)}
                    </td>
                    <td className="num strong">{fmtKzt(calc.totals.profitKzt, 2)}</td>
                    <td className="muted">
                      {calc.totals.allProfitable ? "Прибыльна каждая позиция" : "Есть позиции с нулевой/отрицательной прибылью"}
                    </td>
                  </tr>
                  <tr>
                    <td className="strong">Валовая маржа (%)</td>
                    <td className="num strong">{fmtPct(calc.totals.margin, 1)}</td>
                    <td className="num muted">{fmtPct(calc.totals.margin, 1)}</td>
                    <td className="muted">Чистая прибыль ÷ Выручка</td>
                  </tr>
                  <tr>
                    <td className="strong">Окупаемость вложений (ROI %)</td>
                    <td className="num strong">{fmtPct(calc.totals.roi, 1)}</td>
                    <td className="num muted">{fmtPct(calc.totals.roi, 1)}</td>
                    <td className="muted">Чистая прибыль ÷ Закупка</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Аналитика по категориям */}
          <div className="data-table-wrap">
            <div className="px-5 py-3.5 border-b" style={{ borderColor: "var(--color-hairline, rgba(0,0,0,0.08))" }}>
              <h2 className="font-serif text-lg">Аналитика по категориям</h2>
              <p className="text-xs muted">Распределение закупки, выручки, прибыли, маржи и ROI</p>
            </div>
            <div className="data-table-scroll">
              <table className="data-table text-sm whitespace-nowrap">
                <thead>
                  <tr>
                    <th>Категория</th>
                    <th className="num">Позиций</th>
                    <th className="num">Закупка (€)</th>
                    <th className="num">Выручка (€)</th>
                    <th className="num">Прибыль (€)</th>
                    <th className="num">Прибыль (₸)</th>
                    <th className="num">Доля в прибыли</th>
                    <th className="num">Маржа (%)</th>
                    <th className="num">ROI (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {calc.categories.map((cat) => (
                    <tr key={cat.kategorie}>
                      <td className="strong">{cat.kategorie}</td>
                      <td className="num">{cat.count}</td>
                      <td className="num">{fmtEur(cat.purchaseEur)}</td>
                      <td className="num">{fmtEur(cat.saleEur)}</td>
                      <td
                        className="num strong"
                        style={{
                          color:
                            cat.profitEur >= 0
                              ? "var(--color-vintage-forest, #2d5a3d)"
                              : "var(--color-coral, #c84b31)",
                        }}
                      >
                        {fmtEur(cat.profitEur)}
                      </td>
                      <td className="num muted">{fmtKzt(cat.profitKzt)}</td>
                      <td className="num">
                        <div className="inline-flex items-center gap-2 justify-end">
                          <div
                            className="w-16 h-1.5 overflow-hidden hidden sm:block"
                            style={{ background: "var(--color-paper-warm, #ece7df)", borderRadius: 999 }}
                          >
                            <div
                              style={{
                                width: `${Math.max(0, Math.min(100, cat.profitShare * 100))}%`,
                                height: "100%",
                                background: "var(--color-vintage-forest, #2d5a3d)",
                              }}
                            />
                          </div>
                          <span>{fmtPct(cat.profitShare, 1)}</span>
                        </div>
                      </td>
                      <td className="num">{fmtPct(cat.margin, 1)}</td>
                      <td className="num strong">{fmtPct(cat.roi, 1)}</td>
                    </tr>
                  ))}
                  {calc.categories.length > 0 && (
                    <tr
                      style={{
                        background: "var(--color-paper-warm, #f7f4ef)",
                        fontWeight: 600,
                        borderTop: "2px solid var(--color-hairline, rgba(0,0,0,0.14))",
                      }}
                    >
                      <td>ИТОГО</td>
                      <td className="num">{calc.totals.count}</td>
                      <td className="num">{fmtEur(calc.totals.purchaseEur)}</td>
                      <td className="num">{fmtEur(calc.totals.saleEur)}</td>
                      <td className="num" style={{ color: "var(--color-vintage-forest, #2d5a3d)" }}>
                        {fmtEur(calc.totals.profitEur)}
                      </td>
                      <td className="num muted">{fmtKzt(calc.totals.profitKzt)}</td>
                      <td className="num">100,0%</td>
                      <td className="num">{fmtPct(calc.totals.margin, 1)}</td>
                      <td className="num">{fmtPct(calc.totals.roi, 1)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 3: РЕЙТИНГ ПО ПРИБЫЛИ И ROI (wie Sheet 3 im Excel) ──────── */}
      {tab === "rating" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-xs muted">
              Рейтинг товаров по чистой прибыли и отдаче на вложения ({sortedRanking.length} позиций)
            </p>
            <div className="inline-flex items-center gap-1.5 flex-wrap">
              <span className="text-xs muted inline-flex items-center gap-1">
                <ArrowUpDown className="w-3.5 h-3.5" /> Сортировка:
              </span>
              {(
                [
                  { id: "profit" as const, label: "По прибыли (€)" },
                  { id: "roi" as const, label: "По ROI (%)" },
                  { id: "margin" as const, label: "По марже (%)" },
                  { id: "revenue" as const, label: "По выручке (€)" },
                ]
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setRatingSort(s.id)}
                  className={`px-2.5 py-1 text-xs border transition-colors ${
                    ratingSort === s.id ? "btn-coral btn-coral-sm" : "btn-line"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="data-table-wrap">
            <div className="data-table-scroll">
              <table className="data-table text-sm whitespace-nowrap">
                <thead>
                  <tr>
                    <th className="num">Место</th>
                    <th>Товар</th>
                    <th>Категория</th>
                    <th className="num">Закупка (€)</th>
                    <th className="num">Продажа (€)</th>
                    <th className="num">Прибыль (€)</th>
                    <th className="num">Прибыль (₸)</th>
                    <th className="num">Доля в прибыли</th>
                    <th className="num">Маржа (%)</th>
                    <th className="num">ROI</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRanking.map((row) => (
                    <tr key={row.produkt.id}>
                      <td className="num strong">
                        {row.rank <= 3 ? (
                          <span style={{ color: row.rank === 1 ? "#b08d57" : row.rank === 2 ? "#707880" : "#9c623e" }}>
                            #{row.rank}
                          </span>
                        ) : (
                          row.rank
                        )}
                      </td>
                      <td>
                        <div className="flex flex-col">
                          <Link href={`${base}/produkte/${row.produkt.id}`} className="strong hover:underline">
                            {row.produkt.name}
                          </Link>
                          {row.produkt.artikel_code && (
                            <span className="font-mono text-[11px] muted">{row.produkt.artikel_code}</span>
                          )}
                        </div>
                      </td>
                      <td className="muted">{row.produkt.kategorie_name ?? "Без категории"}</td>
                      <td className="num">{fmtEur(row.purchaseEur)}</td>
                      <td className="num">{fmtEur(row.saleEur)}</td>
                      <td
                        className="num strong"
                        style={{
                          color:
                            row.profitEur >= 0
                              ? "var(--color-vintage-forest, #2d5a3d)"
                              : "var(--color-coral, #c84b31)",
                        }}
                      >
                        {fmtEur(row.profitEur)}
                      </td>
                      <td className="num muted">{fmtKzt(row.profitKzt)}</td>
                      <td className="num muted">{fmtPct(row.profitShare, 1)}</td>
                      <td className="num">{fmtPct(row.margin, 1)}</td>
                      <td className="num strong">{fmtPct(row.roi, 0)}</td>
                    </tr>
                  ))}
                  {sortedRanking.length > 0 && (
                    <tr
                      style={{
                        background: "var(--color-paper-warm, #f7f4ef)",
                        fontWeight: 600,
                        borderTop: "2px solid var(--color-hairline, rgba(0,0,0,0.14))",
                      }}
                    >
                      <td className="num">Σ</td>
                      <td>ИТОГО</td>
                      <td className="muted">—</td>
                      <td className="num">{fmtEur(calc.totals.purchaseEur)}</td>
                      <td className="num">{fmtEur(calc.totals.saleEur)}</td>
                      <td className="num" style={{ color: "var(--color-vintage-forest, #2d5a3d)" }}>
                        {fmtEur(calc.totals.profitEur)}
                      </td>
                      <td className="num muted">{fmtKzt(calc.totals.profitKzt)}</td>
                      <td className="num">100,0%</td>
                      <td className="num">{fmtPct(calc.totals.margin, 1)}</td>
                      <td className="num">{fmtPct(calc.totals.roi, 1)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 4: СКЛАДСКОЙ УЧЁТ (wie Sheet 4 im Excel) ────────────────── */}
      {tab === "sklad" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="kpi">
              <p className="kpi-label">Наименований на складе</p>
              <p className="kpi-value">{skladCalc.totals.count}</p>
            </div>
            <div className="kpi">
              <p className="kpi-label">Общее количество (шт.)</p>
              <p className="kpi-value">{skladCalc.totals.totalUnits}</p>
            </div>
            <div className="kpi">
              <p className="kpi-label">Закупка на складе</p>
              <p className="kpi-value">{fmtEur(skladCalc.totals.purchaseEur)}</p>
              <p className="list-sub">{fmtKzt(skladCalc.totals.purchaseKzt)}</p>
            </div>
            <div className="kpi">
              <p className="kpi-label">Оценка витрины</p>
              <p className="kpi-value">{fmtEur(skladCalc.totals.saleEur)}</p>
              <p className="list-sub">{fmtKzt(skladCalc.totals.saleKzt)}</p>
            </div>
          </div>

          <div className="data-table-wrap">
            <div className="data-table-scroll">
              <table className="data-table text-sm whitespace-nowrap">
                <thead>
                  <tr>
                    <th className="num">№</th>
                    <th>Товар (RU)</th>
                    <th>Product (EN)</th>
                    <th>Категория</th>
                    <th className="num">Кол-во (шт.)</th>
                    <th>Статус</th>
                    <th className="num">Закупка (€)</th>
                    <th className="num">Цена</th>
                    <th>Локация / Примечание</th>
                    <th className="num">Ред.</th>
                  </tr>
                </thead>
                <tbody>
                  {skladCalc.rows.map((row) => {
                    const isEditing = editingId === row.produkt.id;
                    const chip = statusChipStyle(row.statusLabel);
                    return (
                      <tr key={row.produkt.id}>
                        <td className="num muted">{row.index}</td>
                        <td>
                          <div className="flex flex-col">
                            <Link href={`${base}/produkte/${row.produkt.id}`} className="strong hover:underline">
                              {row.produkt.name}
                            </Link>
                            {row.produkt.artikel_code && (
                              <span className="font-mono text-[11px] muted">{row.produkt.artikel_code}</span>
                            )}
                          </div>
                        </td>
                        <td className="muted">{row.produkt.name_en ?? "—"}</td>
                        <td className="muted">{row.produkt.kategorie_name ?? "Без категории"}</td>
                        <td className="num strong">
                          {isEditing ? (
                            <input
                              type="number"
                              min="0"
                              value={editQty}
                              onChange={(e) => setEditQty(e.target.value)}
                              className="field-input py-1 px-2 text-xs w-16 text-right font-mono"
                            />
                          ) : (
                            row.produkt.lagerbestand
                          )}
                        </td>
                        <td>
                          <span
                            className="inline-block px-2 py-0.5 text-xs font-medium border"
                            style={{
                              background: chip.bg,
                              color: chip.color,
                              borderColor: chip.border,
                              borderRadius: "var(--radius-vintage, 4px)",
                            }}
                          >
                            {row.statusLabel}
                          </span>
                        </td>
                        <td className="num">
                          {isEditing ? (
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={editPurchase}
                              onChange={(e) => setEditPurchase(e.target.value)}
                              className="field-input py-1 px-2 text-xs w-20 text-right font-mono"
                            />
                          ) : row.hasPurchasePrice ? (
                            fmtEur(row.purchaseEur)
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="num">
                          {row.saleOriginal > 0 ? fmtNative(row.saleOriginal, row.saleCurrency) : "—"}
                        </td>
                        <td className="muted">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              placeholder="Склад / Витрина"
                              className="field-input py-1 px-2 text-xs w-44"
                            />
                          ) : (
                            row.locationLabel
                          )}
                        </td>
                        <td className="num">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => saveEdit(row.produkt.id)}
                                disabled={rowPending}
                                className="row-action"
                                title="Сохранить"
                                style={{ color: "var(--color-vintage-forest, #2d5a3d)" }}
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                disabled={rowPending}
                                className="row-action"
                                title="Отменить"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEdit(row)}
                              className="row-action"
                              title="Изменить количество / локацию"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {skladCalc.rows.length > 0 && (
                    <tr
                      style={{
                        background: "var(--color-paper-warm, #f7f4ef)",
                        fontWeight: 600,
                        borderTop: "2px solid var(--color-hairline, rgba(0,0,0,0.14))",
                      }}
                    >
                      <td className="num">Σ</td>
                      <td>ИТОГО: {skladCalc.totals.count} наим.</td>
                      <td className="muted">—</td>
                      <td className="muted">—</td>
                      <td className="num">{skladCalc.totals.totalUnits}</td>
                      <td className="muted">В наличии</td>
                      <td className="num">{fmtEur(skladCalc.totals.purchaseEur)}</td>
                      <td className="num">{fmtEur(skladCalc.totals.saleEur)}</td>
                      <td colSpan={2} className="muted">
                        {skladCalc.totals.totalUnits} единиц
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 5: ЛОКАЦИИ И РЕЗЕРВЫ (ehemalige technische Inventory-Ansicht) */}
      {tab === "locations" && inventoryMeta && (
        <div className="space-y-5">
          {inventoryMeta.summary && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="kpi">
                <p className="kpi-label">Локации</p>
                <p className="kpi-value">{inventoryMeta.summary.locations}</p>
              </div>
              <div className="kpi">
                <p className="kpi-label">Отслеживается</p>
                <p className="kpi-value">{inventoryMeta.summary.tracked_products}</p>
              </div>
              <div className="kpi">
                <p className="kpi-label">На складе</p>
                <p className="kpi-value">{inventoryMeta.summary.total_stocked}</p>
              </div>
              <div className="kpi">
                <p className="kpi-label">В резерве</p>
                <p className="kpi-value">{inventoryMeta.summary.total_reserved}</p>
              </div>
              <div className={`kpi${inventoryMeta.summary.low_stock > 0 ? " kpi-accent" : ""}`}>
                <p className="kpi-label">Низкий остаток</p>
                <p className="kpi-value">{inventoryMeta.summary.low_stock}</p>
              </div>
            </div>
          )}

          {inventoryMeta.locations.length > 0 && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {inventoryMeta.locations.map((loc) => (
                <div
                  key={loc.id}
                  className="p-3.5 border"
                  style={{
                    background: "var(--color-paper, #fff)",
                    borderColor: "var(--color-hairline, rgba(0,0,0,0.10))",
                    borderRadius: "var(--radius-vintage, 4px)",
                  }}
                >
                  <p className="strong text-sm">{loc.name}</p>
                  <p className="mono text-xs muted">
                    {loc.code}
                    {loc.is_default ? " · по умолчанию" : ""}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="data-table-wrap">
            <div className="data-table-scroll">
              <table className="data-table text-sm whitespace-nowrap">
                <thead>
                  <tr>
                    <th>Товар</th>
                    <th>Локация</th>
                    <th className="num">На складе</th>
                    <th className="num">Резерв</th>
                    <th className="num">Доступно</th>
                    <th className="num">Legacy</th>
                  </tr>
                </thead>
                <tbody>
                  {inventoryMeta.levels.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 muted">
                        Нет записей по складским уровням
                      </td>
                    </tr>
                  ) : (
                    inventoryMeta.levels.map((lv) => (
                      <tr key={lv.id}>
                        <td>
                          <Link href={`${base}/produkte/${lv.produkt_id}`} className="strong hover:underline">
                            {lv.produkt_name}
                          </Link>
                          <p className="mono text-xs muted">{lv.artikel_code ?? lv.produkt_slug}</p>
                        </td>
                        <td className="muted">{lv.location_name}</td>
                        <td className="num">{lv.stocked_quantity}</td>
                        <td className="num">{lv.reserved_quantity}</td>
                        <td className="num strong">{lv.available_quantity}</td>
                        <td className="num muted">{lv.legacy_lagerbestand}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── Spalten-Sichtbarkeit Modal («Столбцы») ───────────────────── */}
      {colsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(15, 20, 48, 0.55)", backdropFilter: "blur(3px)" }}
          onClick={() => setColsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Столбцы таблицы"
        >
          <div
            className="w-full max-w-md p-5 space-y-4 shadow-2xl"
            style={{ background: "#FFFFFF", borderRadius: 14, border: "1px solid #E6DFD3" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "#EAE2D6" }}>
              <div>
                <h2 className="font-serif text-lg" style={{ color: "#231F1C" }}>Столбцы таблицы</h2>
                <p className="text-xs" style={{ color: "#8A7F74" }}>
                  Снимите галочку, чтобы скрыть ненужный столбец (напр. Product EN)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setColsModalOpen(false)}
                aria-label="Закрыть столбцы"
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-black/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
              {TOGGLEABLE_COLUMNS.map((col) => {
                const visible = !hiddenCols.has(col.key);
                return (
                  <label
                    key={col.key}
                    className="flex items-center gap-2 px-2.5 py-2 text-xs rounded-lg border cursor-pointer select-none"
                    style={{
                      background: visible ? "#FAF7F2" : "#FFFFFF",
                      borderColor: visible ? "#D9CFC3" : "#EFE9DF",
                      color: visible ? "#231F1C" : "#8A7F74",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={() => toggleColumnVisibility(col.key)}
                      className="w-4 h-4 accent-[#5C3A21]"
                    />
                    <span className="truncate">{col.label}</span>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: "#EAE2D6" }}>
              <button
                type="button"
                onClick={showAllColumns}
                disabled={hiddenCols.size === 0}
                className="btn-line text-xs disabled:opacity-40"
              >
                Показать все
              </button>
              <button
                type="button"
                onClick={() => setColsModalOpen(false)}
                className="btn-coral btn-coral-sm"
              >
                Готово
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Dropdown-Listen-Manager Modal («Списки») ─────────────────── */}
      {dropdownModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(15, 20, 48, 0.55)", backdropFilter: "blur(3px)" }}
          onClick={() => setDropdownModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Выпадающие списки"
        >
          <div
            className="w-full max-w-lg p-5 space-y-5 shadow-2xl"
            style={{ background: "#FFFFFF", borderRadius: 14, border: "1px solid #E6DFD3" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "#EAE2D6" }}>
              <div>
                <h2 className="font-serif text-lg" style={{ color: "#231F1C" }}>Выпадающие списки (Dropdowns)</h2>
                <p className="text-xs" style={{ color: "#8A7F74" }}>
                  Добавляйте свои значения для столбцов «Продано / Статус» и «Категория»
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDropdownModalOpen(false)}
                aria-label="Закрыть списки"
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-black/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. Статусы / Продано */}
            <div className="space-y-2.5">
              <p className="text-xs uppercase font-semibold tracking-wider" style={{ color: "#5C3A21" }}>
                Столбец «Продано / Статус»
              </p>
              <div className="flex flex-wrap gap-1.5">
                {statusOptions.map((opt) => (
                  <span
                    key={opt}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full border"
                    style={{ background: "#FAF7F2", borderColor: "#D9CFC3", color: "#231F1C" }}
                  >
                    {opt}
                    {opt !== "yes" && opt !== "no" && (
                      <button
                        type="button"
                        onClick={() => removeCustomStatusOption(opt)}
                        aria-label={`Удалить ${opt}`}
                        className="hover:text-red-700"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (addCustomStatusOption(newStatusDraft)) setNewStatusDraft("");
                }}
              >
                <input
                  type="text"
                  value={newStatusDraft}
                  onChange={(e) => setNewStatusDraft(e.target.value)}
                  placeholder="Напр.: бронь, инстаграм, подарок…"
                  className="field-input flex-1 text-xs"
                />
                <button type="submit" className="btn-coral btn-coral-sm">
                  <Plus className="w-3.5 h-3.5" /> Добавить
                </button>
              </form>
            </div>

            {/* 2. Новая категория */}
            <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: "#EAE2D6" }}>
              <p className="text-xs uppercase font-semibold tracking-wider" style={{ color: "#5C3A21" }}>
                Новая категория товаров
              </p>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newKatDraft.trim();
                  if (!clean) return;
                  startRowTransition(async () => {
                    const res = await reestrKategorieAnlegenAction(clean);
                    if (res.ok && res.kategorie) {
                      const created = res.kategorie;
                      setKatList((prev) => (prev.some((k) => k.id === created.id) ? prev : [...prev, created]));
                      setNewKatDraft("");
                    } else {
                      setRowError(res.fehler ?? "Ошибка создания категории");
                    }
                  });
                }}
              >
                <input
                  type="text"
                  value={newKatDraft}
                  onChange={(e) => setNewKatDraft(e.target.value)}
                  placeholder="Напр.: Фарфор и чайные пары…"
                  className="field-input flex-1 text-xs"
                />
                <button type="submit" disabled={rowPending} className="btn-line text-xs">
                  <Plus className="w-3.5 h-3.5" /> Создать
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ─── Bild-Zoom-Lightbox (Klick auf Spalte C «Фото») ─────────────── */}
      {zoomItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(15, 20, 48, 0.78)", backdropFilter: "blur(4px)" }}
          onClick={() => setZoomItem(null)}
          role="dialog"
          aria-modal="true"
          aria-label={zoomItem.name}
        >
          <div
            className="relative max-w-2xl w-full overflow-hidden shadow-2xl"
            style={{
              background: "#FFFFFF",
              borderRadius: 14,
              border: "1px solid #E6DFD3",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between gap-3 px-4 py-3 border-b"
              style={{ borderColor: "#EAE2D6", background: "#FAF7F2" }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {zoomItem.artikel_code && (
                    <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded" style={{ background: "#FDE4CF", color: "#5C3A21" }}>
                      {zoomItem.artikel_code}
                    </span>
                  )}
                  <span className="text-sm font-semibold truncate" style={{ color: "#231F1C" }}>
                    {zoomItem.name}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-xs font-semibold" style={{ color: "#5C3A21" }}>
                  {zoomItem.priceLabel}
                </span>
                <Link
                  href={`${base}/produkte/${zoomItem.id}`}
                  className="btn-line text-xs py-1 px-2.5"
                >
                  Открыть товар
                </Link>
                <button
                  type="button"
                  onClick={() => setZoomItem(null)}
                  aria-label="Закрыть"
                  className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-black/5"
                  style={{ color: "#6E6359" }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-center p-4" style={{ background: "#F7F3EB", maxHeight: "75vh" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomItem.url}
                alt={zoomItem.name}
                className="max-w-full max-h-[68vh] object-contain rounded-lg shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
