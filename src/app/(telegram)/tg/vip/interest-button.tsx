"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setVipInterestAction } from "./actions";

export function InterestButton({ previewId, interested }: { previewId: string; interested: boolean }) {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  function toggle() {
    if (busy.current) return;
    busy.current = true;
    setError("");
    startTransition(async () => {
      try {
        const result = await setVipInterestAction(previewId, !interested);
        if (!result.ok) setError(result.error ?? "Could not save interest.");
        router.refresh();
      } catch { setError("Could not save interest. Please try again."); }
      finally { busy.current = false; }
    });
  }
  return <div className="space-y-2">
    <button type="button" aria-pressed={interested} disabled={pending} onClick={toggle}
      className="w-full min-h-11 rounded-[10px] border border-[var(--color-coral)] px-4 py-3 text-sm disabled:opacity-50"
      style={{ color: interested ? "inherit" : "white", background: interested ? "transparent" : "var(--color-coral)" }}>
      {pending ? "Saving…" : interested ? "Remove Interest" : "I'm Interested"}
    </button>
    {interested && <p className="text-sm opacity-70" role="status">You have expressed interest</p>}
    {error && <p role="alert" className="text-sm">{error}</p>}
  </div>;
}
