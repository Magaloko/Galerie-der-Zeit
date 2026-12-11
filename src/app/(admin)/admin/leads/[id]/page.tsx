import { getModuleBase } from "@/lib/module-base-server";
import { notFound } from "next/navigation";
import {
  leadById, leadMessages, leadOriginalNachricht, adminBenutzerListe,
} from "@/lib/db/leads";
import { LeadDetailClient } from "./client";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

interface Props { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const l = await leadById(id);
  return { title: l ? `Лид: ${l.kontakt_name ?? l.kontakt_email ?? id}` : "Лид не найден" };
}

export const dynamic = "force-dynamic";

export default async function LeadDetailPage({ params }: Props) {
  const base = await getModuleBase();
  const { id } = await params;
  const [lead, messages, originalText, admins] = await Promise.all([
    leadById(id),
    leadMessages(id),
    leadOriginalNachricht(id),
    adminBenutzerListe(),
  ]);

  if (!lead) notFound();

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-center gap-2 text-xs font-sans text-vintage-dust">
        <BackLink href={`${base}/leads`}>Входящие</BackLink>
        <span>/</span>
        <span className="text-vintage-ink truncate max-w-48">
          {lead.kontakt_name ?? lead.kontakt_email ?? lead.kontakt_handle ?? lead.id.slice(0,8)}
        </span>
      </div>

      <LeadDetailClient
        lead={lead}
        messages={messages}
        originalText={originalText}
        admins={admins}
      />
    </div>
  );
}
