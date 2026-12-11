import { getModuleBase } from "@/lib/module-base-server";
import { notFound } from "next/navigation";
import { newsletterById } from "@/lib/db/newsletter";
import { alleSegments } from "@/lib/db/crm";
import { NewsletterEditor } from "./newsletter-editor";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Редактировать рассылку" };
export const dynamic = "force-dynamic";

export default async function NewsletterEditPage({
  params,
}: { params: Promise<{ id: string }> }) {
  const base = await getModuleBase();
  const { id } = await params;
  const [n, segments] = await Promise.all([newsletterById(id), alleSegments()]);
  if (!n) notFound();

  return (
    <div className="space-y-6 max-w-5xl">
      <nav className="flex items-center gap-2 text-xs font-sans text-vintage-dust">
        <BackLink href={`${base}/newsletter`}>Рассылка</BackLink>
        <span>/</span>
        <span className="text-vintage-ink truncate max-w-72">{n.titel}</span>
      </nav>

      <NewsletterEditor newsletter={n} segments={segments} />
    </div>
  );
}
