import { getModuleBase } from "@/lib/module-base-server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";
import { benutzerListe } from "@/lib/db/benutzer";
import { BenutzerVerwaltungClient } from "./client";
import { BackLink } from "@/components/ui/back-link";
import { Users } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Администраторы" };
export const dynamic = "force-dynamic";

export default async function BenutzerVerwaltungPage() {
  const base = await getModuleBase();
  const session = await auth();
  if (session?.user?.role !== "superadmin") {
    redirect(base);
  }

  const users = await benutzerListe();

  return (
    <div className="max-w-4xl space-y-5">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>

      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Доступ и права
        </p>
        <h1 className="flex items-center gap-2" style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          <Users className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
          Администраторы
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Создание, назначение ролей и деактивация. Доступ к этой странице есть только у superadmin.
        </p>
      </header>

      <BenutzerVerwaltungClient
        users={users}
        currentUserId={session?.user?.id ?? ""}
      />
    </div>
  );
}
