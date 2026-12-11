"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2 } from "lucide-react";
import { produktNeuAnlegenTgAction } from "../actions";
import { haptic } from "../../fx";

/* ──────────────────────────────────────────────────────────────────────────
 * „+ Новый товар" — legt einen leeren Entwurf an und springt direkt in den
 * Editor (/tg/admin/produkte/[id]). Dort: Foto-Upload, Preis, Beschreibung,
 * dann Publish. Bewusst kein eigenes Formular hier — der Editor kann schon
 * alles (DRY).
 * ────────────────────────────────────────────────────────────────────────── */
export function ProduktNeuButton() {
  const router = useRouter();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr]   = useState<string | null>(null);

  const anlegen = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setErr(null);
    haptic("light");
    try {
      const r = await produktNeuAnlegenTgAction();
      if (r.ok) {
        haptic("success");
        router.push(`/tg/admin/produkte/${r.id}`);
      } else {
        haptic("error");
        setErr(r.error);
      }
    } catch {
      setErr("Не удалось создать черновик. Проверьте соединение и попробуйте ещё раз.");
      haptic("error");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={anlegen}
        disabled={busy}
        className="w-full min-h-12 rounded-xl flex items-center justify-center gap-2 py-3 text-base font-semibold disabled:opacity-50"
        style={{
          background:    "var(--color-coral)",
          color:         "var(--tg-app-on-accent)",
          touchAction:   "manipulation",
        }}
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
        Новый товар
      </button>
      {err && (
        <p role="alert" className="mt-1.5 text-sm" style={{ color: "var(--tg-app-error)" }}>
          {err}
        </p>
      )}
    </div>
  );
}
