import { getModuleBase } from "@/lib/module-base-server";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/ui/back-link";
import { landingPageById } from "@/lib/db/landing-pages";
import { brandsAktiv } from "@/lib/db/brands";
import { LandingEditor } from "./landing-editor";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Редактировать лендинг" };
export const dynamic = "force-dynamic";

export default async function LandingEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const base = await getModuleBase();
  const { id } = await params;
  const [page, brands] = await Promise.all([
    landingPageById(id),
    brandsAktiv().catch(() => []),
  ]);
  if (!page) notFound();

  return (
    <div className="space-y-5">
      <nav className="flex items-center gap-2 text-xs font-sans text-vintage-dust">
        <BackLink href={`${base}/landing`}>Лендинги</BackLink>
        <span>/</span>
        <span className="text-vintage-ink truncate max-w-72">{page.titel}</span>
      </nav>

      <LandingEditor page={page} brands={brands} />
    </div>
  );
}
