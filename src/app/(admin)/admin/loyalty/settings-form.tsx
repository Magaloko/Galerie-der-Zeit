"use client";

import { useState } from "react";
import { Save, Loader2 } from "lucide-react";
import type { LoyaltySettings } from "@/lib/db/loyalty";

interface Props {
  initial: LoyaltySettings;
}

export function LoyaltySettingsForm({ initial }: Props) {
  const [settings, setSettings] = useState(initial);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const update = async () => {
    setPending(true);
    setMessage(null);
    try {
      const r = await fetch("/api/admin/loyalty/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const j = await r.json().catch(() => ({}));
      setMessage(r.ok && j.ok ? "Сохранено" : (j.error ?? "Ошибка"));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Ошибка");
    } finally {
      setPending(false);
    }
  };

  const field = (key: keyof LoyaltySettings, label: string, suffix = "") => (
    <div className="space-y-2">
      <label className="block text-sm" style={{ color: "var(--color-ink-soft)" }}>{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="number"
          value={settings[key]}
          onChange={(e) => setSettings(s => ({ ...s, [key]: Number(e.target.value) }))}
          className="w-full p-2 border"
          style={{ borderColor: "var(--color-line)" }}
        />
        {suffix && <span className="text-sm" style={{ color: "var(--color-ink-mute)" }}>{suffix}</span>}
      </div>
    </div>
  );

  return (
    <div className="space-y-5 p-6" style={{ background: "#fff", border: "1px solid var(--color-line)" }}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {field("points_per_eur_cent", "Баллов за 1 € цент", "балл/цент")}
        {field("points_value_cents", "Ценность балла", "центов/балл")}
        {field("min_points_redeem", "Мин. для списания", "баллов")}
        {field("max_redeem_percent", "Макс. % скидки", "%")}
        {field("level_silver_threshold", "Silver уровень", "баллов")}
        {field("level_gold_threshold", "Gold уровень", "баллов")}
        {field("level_platinum_threshold", "Platinum уровень", "баллов")}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button
          type="button"
          onClick={update}
          disabled={pending}
          className="flex items-center gap-2 px-5 py-2.5 text-[11px] uppercase font-medium"
          style={{
            letterSpacing: "0.22em",
            background:    pending ? "var(--color-bone)" : "var(--color-coral)",
            color:         pending ? "var(--color-ink-mute)" : "#fff",
          }}
        >
          {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Сохранить
        </button>
        {message && (
          <span className="text-sm" style={{ color: message.includes("Ошибка") ? "var(--color-coral-deep)" : "#52663F" }}>{message}</span>
        )}
      </div>
    </div>
  );
}
