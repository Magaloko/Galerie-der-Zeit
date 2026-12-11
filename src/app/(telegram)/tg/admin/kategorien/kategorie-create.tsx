"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2, Check } from "lucide-react";
import { kategorieErstellenAction } from "../actions";
import { haptic } from "../../fx";

export function KategorieCreate({ parents }: { parents: { id: number; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen]   = useState(false);
  const [name, setName]   = useState("");
  const [eltern, setEltern] = useState("");
  const [pending, start]  = useTransition();
  const [flash, setFlash] = useState<{ t: "ok" | "err"; m: string } | null>(null);

  const create = () => start(async () => {
    const r = await kategorieErstellenAction(name, eltern ? parseInt(eltern, 10) : null);
    if (r.ok) {
      haptic("success");
      setFlash({ t: "ok", m: "Создано" });
      setName(""); setEltern("");
      setTimeout(() => { setFlash(null); setOpen(false); router.refresh(); }, 900);
    } else {
      haptic("error");
      setFlash({ t: "err", m: r.error });
    }
  });

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium"
        style={{ letterSpacing: "normal", background: "var(--color-coral)", color: "var(--tg-app-on-accent)" }}>
        <Plus className="w-3.5 h-3.5" /> Новая категория
      </button>
    );
  }

  return (
    <div className="p-3 space-y-2" style={{ background: "var(--tg-app-surface)", border: "1px solid var(--tg-app-border)" }}>
      <input value={name} onChange={e => setName(e.target.value)} placeholder="Название категории"
        className="w-full px-2.5 py-2 text-sm" style={{ background: "var(--color-bone)", border: "1px solid var(--tg-app-border)", color: "var(--tg-app-text)" }} />
      <select value={eltern} onChange={e => setEltern(e.target.value)}
        className="w-full px-2.5 py-2 text-sm" style={{ background: "var(--color-bone)", border: "1px solid var(--tg-app-border)", color: "var(--tg-app-text)" }}>
        <option value="">— верхний уровень —</option>
        {parents.map(p => <option key={p.id} value={p.id}>↳ в «{p.name}»</option>)}
      </select>
      {flash && <p className="text-sm" style={{ color: flash.t === "ok" ? "var(--tg-app-success)" : "var(--tg-app-error)" }}>
        {flash.t === "ok" ? <Check className="w-3 h-3 inline mr-1" /> : null}{flash.m}
      </p>}
      <div className="flex gap-2">
        <button type="button" disabled={pending || name.trim().length < 2} onClick={create}
          className="flex-1 py-2 text-sm font-medium disabled:opacity-40" style={{ background: "var(--color-coral)", color: "var(--tg-app-on-accent)" }}>
          {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : "Создать"}
        </button>
        <button type="button" onClick={() => setOpen(false)}
          className="px-3 py-2 text-sm uppercase" style={{ background: "var(--color-bone)", color: "var(--tg-app-label)", border: "1px solid var(--tg-app-border)" }}>
          Отмена
        </button>
      </div>
    </div>
  );
}
