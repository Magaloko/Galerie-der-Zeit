"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setVipMembershipAction } from "./vip-actions";

export function VipToggle({ customerId, active, linked }: { customerId: string; active: boolean; linked: boolean }) {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  function toggle() {
    if (busy.current || !window.confirm(active ? "Отозвать доступ клиента к VIP-подборке?" : "Предоставить клиенту доступ к VIP-подборке?")) return;
    busy.current = true;
    setError("");
    startTransition(async () => {
      try {
        const result = await setVipMembershipAction(customerId, !active);
        if (!result.ok) setError(result.error ?? "Не удалось изменить VIP-доступ.");
        router.refresh();
      } catch { setError("Не удалось изменить VIP-доступ. Повторите попытку."); }
      finally { busy.current = false; }
    });
  }
  return <section className="my-4 space-y-2 rounded-[14px] border border-[var(--tg-app-border)] p-3">
    <p className="text-sm">VIP-доступ: {active ? "включён" : "выключен"}</p>
    <button type="button" role="switch" aria-label="VIP-доступ" aria-checked={active}
      disabled={pending || (!linked && !active)} onClick={toggle}
      className="min-h-11 rounded-[10px] border border-[var(--tg-app-border)] px-4 py-2 text-sm disabled:opacity-50">
      {pending ? "Сохраняем…" : active ? "Отозвать VIP-доступ" : "Включить VIP-доступ"}
    </button>
    {!linked && !active && <p className="text-sm opacity-70">Сначала привяжите клиента к Telegram.</p>}
    {error && <p role="alert" className="text-sm">{error}</p>}
  </section>;
}
