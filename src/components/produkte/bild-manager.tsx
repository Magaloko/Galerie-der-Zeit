"use client";

import { useState, useCallback } from "react";
import { BildUploadZone } from "./bild-upload-zone";
import { BildGalerie } from "./bild-galerie";
import type { Produktbild } from "@/types/produkt";

interface Props {
  produktId:     string;
  initialBilder: Produktbild[];
}

export function BildManager({ produktId, initialBilder }: Props) {
  const [bilder, setBilder] = useState<Produktbild[]>(initialBilder);

  // Server liefert vollständiges Produktbild zurück (inkl. url_thumb/medium/large)
  const handleUpload = useCallback((neu: Produktbild) => {
    setBilder(prev => [
      // Wenn neu das Hauptbild ist, alle anderen zurücksetzen
      ...prev.map(b => neu.ist_hauptbild ? { ...b, ist_hauptbild: false } : b),
      neu,
    ]);
  }, []);

  return (
    <div className="space-y-4">
      {bilder.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-xs text-[var(--color-ink-mute)] font-sans">
              Star = cover photo · drag to reorder
            </p>
          </div>
          <BildGalerie initialBilder={bilder} produktId={produktId} />
        </div>
      )}

      <div
        className={bilder.length > 0 ? "pt-3 border-t space-y-2.5" : "space-y-2.5"}
        style={bilder.length > 0 ? { borderColor: "var(--color-line)" } : undefined}
      >
        <p className="text-xs font-sans uppercase tracking-widest" style={{ color: "var(--color-ink-soft)" }}>
          {bilder.length > 0 ? "Add more photos" : "Upload photos"}
        </p>
        <BildUploadZone produktId={produktId} onUpload={handleUpload} />
      </div>
    </div>
  );
}
