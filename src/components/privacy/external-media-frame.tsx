"use client";

import { ShieldCheck } from "lucide-react";
import { useCookieConsent } from "@/hooks/use-cookie-consent";

export function ExternalMediaFrame({ src, title }: { src: string; title: string }) {
  const { hydrated, externalMediaErlaubt, aktualisiere } = useCookieConsent();

  if (!hydrated || !externalMediaErlaubt) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-black text-white">
        <ShieldCheck className="w-6 h-6" />
        <p className="text-sm">Для показа видео требуется загрузка внешнего сервиса.</p>
        <button
          type="button"
          className="btn-coral btn-coral-sm"
          onClick={() => aktualisiere({ external_media: true })}
        >
          Разрешить и показать
        </button>
      </div>
    );
  }

  return (
    <iframe
      src={src}
      className="absolute inset-0 w-full h-full"
      style={{ border: 0 }}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
      title={title}
    />
  );
}
