"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

export function LeadPhotoAttachments({ attachments }: { attachments?: { url: string; mime?: string }[] }) {
  const [selected, setSelected] = useState<{ url: string; index: number } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!selected) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.current?.open) dialog.current?.showModal();
    return () => { document.body.style.overflow = previous; };
  }, [selected]);
  const photos = (attachments ?? []).filter(photo => photo.mime === "image/webp" && /^\/api\/lead-photos\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(photo.url)).slice(0, 3);
  if (!photos.length) return null;
  return <><div className="mt-3 grid grid-cols-2 gap-2" aria-label="Фотографии клиента">
    {photos.map((photo, index) => <button type="button" key={photo.url} onClick={() => setSelected({ url: photo.url, index })} className="block min-w-0" aria-label={`Открыть фото ${index + 1}`}>
      {/* Authenticated images must use the browser session directly. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt={`Фото клиента ${index + 1}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
    </button>)}
  </div>
    {selected && <dialog ref={dialog} aria-label="Фото клиента" onClose={() => setSelected(null)}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      className="m-auto max-h-[90dvh] max-w-[95vw] rounded-xl border-0 p-0 backdrop:bg-black/80"
      style={{ background: "var(--tg-theme-section-bg-color, var(--color-app-surface))", color: "var(--tg-theme-text-color, var(--color-ink))" }}>
      <div className="flex items-center justify-between gap-3 px-3"><span>Фото {selected.index + 1}</span>
        <button type="button" aria-label="Закрыть фото" onClick={() => dialog.current?.close()} className="flex h-11 w-11 items-center justify-center"><X size={20} aria-hidden="true" /></button>
      </div>
      {/* Keep the authenticated image viewer in the Mini App webview. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={selected.url} alt={`Фото клиента ${selected.index + 1}`} className="max-h-[75dvh] max-w-full object-contain" />
    </dialog>}
  </>;
}
