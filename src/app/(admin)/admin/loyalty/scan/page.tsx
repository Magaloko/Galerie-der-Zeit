import { auth } from "@/lib/auth/config";
import { redirect } from "next/navigation";
import { requireModul } from "@/lib/db/operator-modules";
import { LoyaltyScanner } from "./scanner";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "QR-Scanner · Loyalty" };
export const dynamic = "force-dynamic";

export default async function LoyaltyScanPage() {
  await requireModul("loyalty");
  const session = await auth();
  if (!session || (session.user?.role !== "admin" && session.user?.role !== "superadmin")) {
    redirect("/login");
  }

  return (
    <div className="space-y-6">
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
          QR-Scanner
        </h1>
      </div>

      <LoyaltyScanner />
    </div>
  );
}
