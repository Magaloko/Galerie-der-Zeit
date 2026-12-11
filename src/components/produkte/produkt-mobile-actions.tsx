"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { MoreHorizontal, ExternalLink, Copy, Image as ImageIcon, Trash2 } from "lucide-react";

interface Props {
  produktName: string;
  storeHref: string;
  bilderHref: string;
  duplicateAction: () => Promise<void>;
  deleteAction: () => Promise<void>;
}

export function ProduktMobileActions({
  produktName,
  storeHref,
  bilderHref,
  duplicateAction,
  deleteAction,
}: Props) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <div className="relative lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Дополнительные действия"
        aria-expanded={open}
        className="w-10 h-10 flex items-center justify-center border transition-colors"
        style={{
          borderRadius: "var(--radius-app)",
          borderColor: "var(--color-line)",
          background: "var(--color-app-surface)",
          color: "var(--color-ink)",
        }}
      >
        <MoreHorizontal className="w-5 h-5" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div
            className="absolute right-0 mt-1.5 w-52 py-1.5 z-50 border shadow-lg"
            style={{
              borderRadius: "var(--radius-app)",
              background: "var(--color-app-surface)",
              borderColor: "var(--color-line)",
            }}
          >
            <a
              href={storeHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm hover:opacity-80"
              style={{ color: "var(--color-ink)" }}
            >
              <ExternalLink className="w-4 h-4" style={{ color: "var(--color-ink-mute)" }} />
              Открыть в магазине
            </a>
            <Link
              href={bilderHref}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm hover:opacity-80"
              style={{ color: "var(--color-ink)" }}
            >
              <ImageIcon className="w-4 h-4" style={{ color: "var(--color-ink-mute)" }} />
              Галерея фото
            </Link>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                startTransition(async () => { await duplicateAction(); });
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-left hover:opacity-80 disabled:opacity-40"
              style={{ color: "var(--color-ink)" }}
            >
              <Copy className="w-4 h-4" style={{ color: "var(--color-ink-mute)" }} />
              Дублировать
            </button>
            <div className="my-1 border-t" style={{ borderColor: "var(--color-line)" }} />
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                if (!confirm(`Удалить «${produktName}»? Если товар не покупали, он будет скрыт в Telegram и полностью удалён.`)) return;
                startTransition(async () => { await deleteAction(); });
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-left font-medium hover:opacity-80 disabled:opacity-40"
              style={{ color: "var(--color-vintage-burgundy)" }}
            >
              <Trash2 className="w-4 h-4" />
              Удалить товар
            </button>
          </div>
        </>
      )}
    </div>
  );
}
