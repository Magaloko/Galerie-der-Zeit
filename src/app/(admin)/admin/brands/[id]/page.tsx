import { getModuleBase } from "@/lib/module-base-server";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/ui/back-link";
import { brandById } from "@/lib/db/brands";
import { BrandEditor } from "./brand-editor";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Редактировать бренд" };
export const dynamic = "force-dynamic";

export default async function BrandEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const base = await getModuleBase();
  const { id } = await params;
  const brand = await brandById(id);
  if (!brand) notFound();

  return (
    <div className="space-y-5">
      <nav className="flex items-center gap-2 text-xs font-sans text-vintage-dust">
        <BackLink href={`${base}/brands`}>Бренды</BackLink>
        <span>/</span>
        <span className="text-vintage-ink truncate max-w-72">{brand.name}</span>
      </nav>

      <BrandEditor brand={brand} />
    </div>
  );
}
