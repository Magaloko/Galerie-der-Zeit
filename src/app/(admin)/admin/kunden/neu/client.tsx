"use client";

import { useActionState, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "lucide-react";
import { kundeAnlegenAction, type KundeAnlegenResult } from "./actions";

export function KundeAnlegenFormular() {
  const [state, formAction, isPending] = useActionState<KundeAnlegenResult | null, FormData>(
    kundeAnlegenAction, null,
  );
  const [typ, setTyp] = useState<"b2c" | "b2b">("b2c");

  return (
    <form action={formAction} className="space-y-5 max-w-xl">
      {state?.ok === false && (
        <div className="settings-danger flex items-center gap-3 p-4 text-sm font-sans" style={{ color: "#A53E26" }}>
          <AlertCircle className="w-4 h-4 shrink-0" /> {state.fehler}
        </div>
      )}

      <Input label="E-mail" name="email" type="email" tone="app" required autoComplete="off" />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input label="Имя"     name="vorname"  tone="app" />
        <Input label="Фамилия" name="nachname" tone="app" />
      </div>

      <Input label="Телефон" name="telefon" type="tel" tone="app" />

      {/* Kundentyp-Segment → schreibt in verstecktes Feld customer_type */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-sans uppercase tracking-widest" style={{ color: "var(--color-ink-mute)" }}>
          Тип клиента
        </span>
        <input type="hidden" name="customer_type" value={typ} />
        <div className="inline-flex p-0.5 w-fit" style={{ background: "var(--color-bone)", borderRadius: "var(--radius-app)" }}>
          {([["b2c", "Частный"], ["b2b", "B2B"]] as const).map(([v, lbl]) => (
            <button
              key={v} type="button" onClick={() => setTyp(v)} aria-pressed={typ === v}
              className="px-4 h-9 text-sm transition-colors"
              style={{
                borderRadius: "var(--radius-app)",
                background:   typ === v ? "var(--color-app-surface)" : "transparent",
                color:        typ === v ? "var(--color-coral)" : "var(--color-ink-mute)",
                boxShadow:    typ === v ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {typ === "b2b" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Название компании" name="company_name" tone="app" required />
          <Input label="БИН / УНП"          name="ust_id"       tone="app" />
        </div>
      )}

      <Textarea label="Внутренняя заметка" name="notiz" tone="app" rows={3} />

      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox" name="einladen" defaultChecked
          style={{ accentColor: "var(--color-coral)", width: 18, height: 18, marginTop: 2 }}
        />
        <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>
          Пригласить в личный кабинет
          <span className="block text-xs" style={{ color: "var(--color-ink-mute)" }}>
            Клиент получит письмо со ссылкой для установки пароля (действует 7 дней).
          </span>
        </span>
      </label>

      <div className="flex justify-end pt-2">
        <Button variant="step" type="submit" loading={isPending}>Создать клиента</Button>
      </div>
    </form>
  );
}
