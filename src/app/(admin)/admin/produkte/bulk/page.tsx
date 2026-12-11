import { getModuleBase } from "@/lib/module-base-server";
import { BackLink } from "@/components/ui/back-link";
import { UploadVolumeBanner } from "@/components/produkte/upload-volume-banner";
import { BulkUploader } from "./bulk-uploader";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Фото пачкой → черновики" };

export default async function BulkUploadPage() {
  const base = await getModuleBase();
  return (
    <div className="max-w-3xl space-y-6">
      <nav className="text-[11px] uppercase font-medium flex items-center gap-2" style={{ letterSpacing: "0.18em", color: "var(--color-ink-mute)" }}>
        <BackLink href={`${base}/produkte/entwuerfe`}>Черновики</BackLink>
        <span>/</span>
        <span style={{ color: "var(--color-ink)" }}>Загрузка пачкой</span>
      </nav>

      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Массовое добавление
        </p>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 28, color: "var(--color-ink)" }}>
          Фото пачкой → черновики
        </h1>
        <p className="text-vintage-dust text-xs font-sans mt-1">
          Выберите много фото — для каждого создаётся черновик. Затем в «Черновиках»
          заполните ИИ/вручную и опубликуйте.
        </p>
      </header>

      <UploadVolumeBanner />
      <BulkUploader />
    </div>
  );
}
