import { auth } from "@/lib/auth/config";
import { redirect } from "next/navigation";
import { requireModul } from "@/lib/db/operator-modules";
import { loyaltySettingsLaden } from "@/lib/db/loyalty";
import { LoyaltySettingsForm } from "./settings-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Loyalty-Einstellungen" };
export const dynamic = "force-dynamic";

export default async function LoyaltyAdminPage() {
  await requireModul("loyalty");
  const session = await auth();
  if (!session || (session.user?.role !== "admin" && session.user?.role !== "superadmin")) {
    redirect("/login");
  }

  const settings = await loyaltySettingsLaden();

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <p
          className="text-[11px] uppercase font-medium mb-2"
          style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
        >
          ✦ Бонусы
        </p>
        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize:   28,
            color:      "var(--color-ink)",
          }}
        >
          Настройки Loyalty
        </h1>
      </div>

      <LoyaltySettingsForm initial={settings} />
    </div>
  );
}
