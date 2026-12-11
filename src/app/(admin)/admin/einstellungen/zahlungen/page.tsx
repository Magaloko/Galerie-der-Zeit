import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import { getModuleBase } from "@/lib/module-base-server";
import { PaymentSettingsForm } from "./client";
import { BackLink } from "@/components/ui/back-link";
import { getSiteUrl } from "@/lib/site-url";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Настройки оплаты" };
export const dynamic = "force-dynamic";

export default async function ZahlungenEinstellungenPage() {
  const session = await auth();
  if (!session?.user?.role || (session.user.role !== "admin" && session.user.role !== "superadmin")) {
    redirect("/admin");
  }

  const [base, settings] = await Promise.all([
    getModuleBase(),
    systemEinstellungenLaden(),
  ]);

  return (
    <div className="space-y-5 max-w-3xl">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>

      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Оплата
        </p>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          Платёжные шлюзы
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Stripe, PayPal и крипто-оплата — включаются администратором
        </p>
      </header>

      <PaymentSettingsForm settings={settings} baseUrl={getSiteUrl()} />
    </div>
  );
}
