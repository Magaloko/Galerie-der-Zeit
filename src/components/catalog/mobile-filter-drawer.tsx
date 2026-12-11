"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import vintageStyles from "@/app/(public)/katalog/katalog-vintage.module.css";

interface MobileFilterDrawerProps {
  activeCount: number;
  label: string;
  children: ReactNode;
  variant?: "default" | "vintage";
}

export function MobileFilterDrawer({ activeCount, label, children, variant = "default" }: MobileFilterDrawerProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div className="lg:hidden">
      {variant === "vintage" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className={activeCount > 0 ? `${vintageStyles.controlBox} ${vintageStyles.controlBoxActive}` : vintageStyles.controlBox}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          <span>{label}</span>
          {activeCount > 0 && (
            <span className={vintageStyles.filterBadge}>{activeCount}</span>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="inline-flex min-h-11 items-center gap-2 px-4 py-2 text-[11px] uppercase font-medium transition-colors"
          style={{
            letterSpacing: "0.22em",
            background:    activeCount > 0 ? "var(--color-ink)" : "transparent",
            color:         activeCount > 0 ? "var(--color-paper)" : "var(--color-ink)",
            border:        `1px solid ${activeCount > 0 ? "var(--color-ink)" : "var(--color-line)"}`,
          }}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
          <span>{label}</span>
          {activeCount > 0 && (
            <span
              className="ml-0.5 px-1.5 py-0.5 text-[10px]"
              style={{
                background: "var(--color-coral)",
                color:      "#fff",
                fontFamily: "var(--font-mono)",
              }}
            >
              {activeCount}
            </span>
          )}
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={label}
        >
          <button
            type="button"
            aria-label="Close filters"
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-black/45"
          />
          <div
            className="relative z-10 flex h-full w-full max-w-sm flex-col overflow-y-auto p-6"
            style={{
              background: "var(--color-bone)",
              color:      "var(--color-ink)",
            }}
          >
            <div
              className="mb-6 flex items-center justify-between border-b pb-4"
              style={{ borderColor: "var(--color-line)" }}
            >
              <p
                className="text-[11px] uppercase font-medium"
                style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
              >
                {label}
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close filters"
                className="inline-flex min-h-11 min-w-11 items-center justify-center"
                style={{ color: "var(--color-ink)" }}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            <div
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a")) {
                  setOpen(false);
                }
              }}
            >
              {children}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
