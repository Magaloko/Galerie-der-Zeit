"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, Loader2, AlertCircle } from "lucide-react";
import { haptic } from "../fx";
import { useTelegramPost } from "../use-telegram-post";

/* ──────────────────────────────────────────────────────────────────────────
 * AccountCreateForm — 1-Tap-Konto für Telegram-first-Nutzer.
 *
 * Liest initData aus window.Telegram.WebApp und POSTet an
 * /api/telegram/account-create. Bei Erfolg ist der Session-Cookie gesetzt →
 * router.refresh() zeigt sofort das echte Profil.
 *
 * Keine E-Mail nötig — die kann der Nutzer später im Profil ergänzen.
 * ────────────────────────────────────────────────────────────────────────── */
export function AccountCreateForm() {
  const router = useRouter();
  const { busy, post } = useTelegramPost();
  const [error, setError] = useState<string | null>(null);

  const anlegen = async () => {
    setError(null);
    const r = await post<{ ok?: boolean; error?: string }>("/api/telegram/account-create");
    if (r.ok && r.data.ok) {
      haptic("success");
      router.refresh();
    } else {
      setError(r.error ?? r.data.error ?? "Could not create profile.");
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={anlegen}
        disabled={busy}
        className="w-full flex items-center justify-center gap-2 py-3.5 text-[12px] uppercase font-medium disabled:opacity-60"
        style={{ letterSpacing: "0.18em", background: "var(--color-coral)", color: "#fff", touchAction: "manipulation" }}
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
        Create Profile
      </button>
      <p className="text-[11px] text-center px-2"
        style={{ fontStyle: "italic", color: "var(--tg-theme-hint-color, var(--color-ink-soft))" }}>
        No email or password needed — everything is linked to your Telegram. You can add an email later.
      </p>
      {error && (
        <p className="flex items-center justify-center gap-1.5 text-[12px]"
          style={{ color: "var(--color-coral-deep, #A53E26)" }}>
          <AlertCircle className="w-3.5 h-3.5" /> {error}
        </p>
      )}
    </div>
  );
}
