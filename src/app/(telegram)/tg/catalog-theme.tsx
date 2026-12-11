"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type CatalogTheme = "auto" | "light" | "dark";
const storageKey = "gdt:catalog-theme";
const changeEvent = "gdt:catalog-theme-change";
let memoryTheme: CatalogTheme | null = null;

function getTheme(): CatalogTheme {
  if (memoryTheme !== null) return memoryTheme;
  try {
    const saved = window.localStorage.getItem(storageKey);
    return saved === "light" || saved === "dark" ? saved : "auto";
  } catch { return "auto"; }
}
function subscribe(onChange: () => void) {
  const storageChanged = (event: StorageEvent) => {
    if (event.key !== null && event.key !== storageKey) return;
    memoryTheme = null;
    onChange();
  };
  window.addEventListener("storage", storageChanged);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", storageChanged);
    window.removeEventListener(changeEvent, onChange);
  };
}
const serverTheme = (): CatalogTheme => "auto";

export function useCatalogTheme() {
  return useSyncExternalStore(subscribe, getTheme, serverTheme);
}

function choose(theme: CatalogTheme) {
  memoryTheme = theme;
  try { window.localStorage.setItem(storageKey, theme); } catch { /* Session fallback when storage is unavailable. */ }
  window.dispatchEvent(new Event(changeEvent));
}

export function CatalogThemeSwitcher({ value }: { value: CatalogTheme }) {
  return (
    <div className="tg-catalog-theme" role="group" aria-label="Catalog theme">
      {(["auto", "light", "dark"] as const).map(theme => {
        const label = theme === "auto" ? "Auto — match Telegram" : theme === "light" ? "Light theme" : "Dark theme";
        return (
          <button
            key={theme}
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={value === theme}
            onClick={() => choose(theme)}
          >
            {theme === "auto" ? <span>Auto</span> : theme === "light" ? <Sun aria-hidden="true" size={14} /> : <Moon aria-hidden="true" size={14} />}
          </button>
        );
      })}
    </div>
  );
}
