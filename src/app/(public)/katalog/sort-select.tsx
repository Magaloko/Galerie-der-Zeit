"use client";

import { useRouter } from "next/navigation";
import vintageStyles from "./katalog-vintage.module.css";

export function SortSelect({
  current,
  baseQuery,
  labels,
  variant = "default",
}: {
  current: string;
  /** Aktuelle Query-Params (ohne sortierung + seite) */
  baseQuery: Record<string, string>;
  labels: { neu: string; preis_asc: string; preis_desc: string; name: string };
  variant?: "default" | "vintage";
}) {
  const router = useRouter();
  const handleChange = (value: string) => {
    const qs = new URLSearchParams({ ...baseQuery, sortierung: value, seite: "1" });
    router.push(`/katalog?${qs}`);
  };

  if (variant === "vintage") {
    return (
      <div className={vintageStyles.sortWrapper}>
        <select
          defaultValue={current}
          aria-label="Sort by"
          onChange={(e) => handleChange(e.target.value)}
          className={`${vintageStyles.controlBox} ${vintageStyles.sortSelect}`}
        >
          <option value="neu">{labels.neu}</option>
          <option value="preis_asc">{labels.preis_asc}</option>
          <option value="preis_desc">{labels.preis_desc}</option>
          <option value="name">{labels.name}</option>
        </select>
        <svg className={vintageStyles.sortChevron} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>
    );
  }

  return (
    <select
      defaultValue={current}
      onChange={(e) => handleChange(e.target.value)}
      className="px-4 py-2 text-[11px] uppercase font-medium focus:outline-none cursor-pointer"
      style={{
        letterSpacing: "0.22em",
        background:    "transparent",
        color:         "var(--color-ink)",
        border:        "1px solid var(--color-line)",
        borderRadius:  0,
      }}
    >
      <option value="neu">{labels.neu}</option>
      <option value="preis_asc">{labels.preis_asc}</option>
      <option value="preis_desc">{labels.preis_desc}</option>
      <option value="name">{labels.name}</option>
    </select>
  );
}
