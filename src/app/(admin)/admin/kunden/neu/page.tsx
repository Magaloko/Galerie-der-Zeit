import { getModuleBase } from "@/lib/module-base-server";
import { requireModul } from "@/lib/db/operator-modules";
import { UserPlus } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { KundeAnlegenFormular } from "./client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Новый клиент" };
export const dynamic = "force-dynamic";

export default async function KundeNeuPage() {
  await requireModul("kunden");
  const base = await getModuleBase();

  return (
    <div className="space-y-5 max-w-xl">
      <BackLink href={`${base}/kunden`}>Клиенты</BackLink>

      <header>
        <p className="eyebrow">✦ Клиенты</p>
        <h1 className="list-title flex items-center gap-2">
          <UserPlus className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
          Новый клиент
        </h1>
        <p className="list-sub">Создать клиента с доступом в личный кабинет</p>
      </header>

      <KundeAnlegenFormular />
    </div>
  );
}
