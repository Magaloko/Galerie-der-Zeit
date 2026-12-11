"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

interface PriceFilterProps {
  minPreis?: number;
  maxPreis?: number;
  /** Aktuelle Query-Params ohne min_preis, max_preis und seite */
  baseQuery: Record<string, string>;
  onApply?: () => void;
  className?: string;
}

function parsePriceInput(raw: string): number | undefined {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.round(num);
}

export function PriceFilter({
  minPreis,
  maxPreis,
  baseQuery,
  onApply,
  className,
}: PriceFilterProps) {
  const router = useRouter();
  const [minVal, setMinVal] = useState(minPreis !== undefined ? String(minPreis) : "");
  const [maxVal, setMaxVal] = useState(maxPreis !== undefined ? String(maxPreis) : "");

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    let minNum = parsePriceInput(minVal);
    let maxNum = parsePriceInput(maxVal);

    if (minNum !== undefined && maxNum !== undefined && minNum > maxNum) {
      [minNum, maxNum] = [maxNum, minNum];
      setMinVal(String(minNum));
      setMaxVal(String(maxNum));
    }

    const qs = new URLSearchParams({ ...baseQuery, seite: "1" });
    if (minNum !== undefined) qs.set("min_preis", String(minNum));
    if (maxNum !== undefined) qs.set("max_preis", String(maxNum));

    onApply?.();
    router.push(`/katalog?${qs.toString()}`);
  };

  return (
    <form onSubmit={handleSubmit} className={`pb-6 ${className ?? ""}`} aria-label="Filter by price">
      <p
        className="text-[10px] uppercase font-medium mb-3"
        style={{ letterSpacing: "0.28em", color: "var(--color-ink-soft)" }}
      >
        Price (USD)
      </p>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="sr-only">Minimum price</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="From"
            value={minVal}
            onChange={(e) => setMinVal(e.target.value)}
            className="w-full min-h-11 px-3 py-2 text-sm focus:outline-none"
            style={{
              background: "var(--color-paper)",
              color:      "var(--color-ink)",
              border:     "1px solid var(--color-line)",
            }}
          />
        </label>
        <label className="block">
          <span className="sr-only">Maximum price</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="To"
            value={maxVal}
            onChange={(e) => setMaxVal(e.target.value)}
            className="w-full min-h-11 px-3 py-2 text-sm focus:outline-none"
            style={{
              background: "var(--color-paper)",
              color:      "var(--color-ink)",
              border:     "1px solid var(--color-line)",
            }}
          />
        </label>
      </div>
      <button
        type="submit"
        className="mt-2.5 w-full min-h-11 px-4 py-2 text-[11px] uppercase font-medium transition-opacity hover:opacity-90 cursor-pointer"
        style={{
          letterSpacing: "0.2em",
          background:    "var(--color-ink)",
          color:         "var(--color-paper)",
        }}
      >
        Apply
      </button>
    </form>
  );
}
