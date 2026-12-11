"use client";

import { useActionState, type ReactNode } from "react";
type AdminActionResult = { ok: true; message?: string } | { ok: false; error: string };

/** Bound server actions cross the RSC boundary directly; errors stay visible. */
export function AdminActionForm({ action, children, className }: {
  action: (formData: FormData) => Promise<AdminActionResult>;
  children: ReactNode;
  className?: string;
}) {
  const [result, submit, pending] = useActionState(
    async (_previous: AdminActionResult | null, data: FormData) => action(data),
    null,
  );
  return <form action={submit} className="space-y-2">
    <fieldset disabled={pending} className={className ?? "space-y-2 min-w-0"}>
      {children}
    </fieldset>
    {result && !result.ok && <p role="alert" className="text-sm text-red-700">{result.error}</p>}
    {result?.ok && result.message && <p role="status" className="text-sm">{result.message}</p>}
  </form>;
}
