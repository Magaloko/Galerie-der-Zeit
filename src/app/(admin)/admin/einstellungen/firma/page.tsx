import { getModuleBase } from "@/lib/module-base-server";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import { getStripeConfig } from "@/lib/affiliate/stripe";
import { EinstellungenFormular } from "../einstellungen-formular";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Компания и выплаты" };
export const dynamic = "force-dynamic";

async function stripeSdkVerfuegbar(): Promise<boolean> {
  try {
    // Bypass TypeScript resolution (Modul ist optional, wird via npm i stripe nachinstalliert)
    const moduleName = "stripe";
    await import(/* @vite-ignore */ /* webpackIgnore: true */ moduleName);
    return true;
  } catch {
    return false;
  }
}

export default async function FirmaEinstellungenPage() {
  const base = await getModuleBase();
  const [settings, sdkInstalled] = await Promise.all([
    systemEinstellungenLaden(),
    stripeSdkVerfuegbar(),
  ]);
  const stripeCfg = getStripeConfig();

  return (
    <div className="space-y-5 max-w-3xl">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>

      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Настройки компании
        </p>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          Компания и выплаты
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Реквизиты, SEPA, Stripe Connect и cookie-баннер. Изменения сохраняются общей кнопкой внизу формы.
        </p>
      </header>

      <nav aria-label="Разделы настроек компании" className="flex flex-wrap gap-2">
        {[
          ["company", "Данные компании"],
          ["payouts", "Банковские выплаты"],
          ["stripe-connect", "Выплаты партнёрам"],
          ["cookies", "Cookie-баннер"],
        ].map(([id, title]) => (
          <a key={id} href={`#${id}`} className="settings-section-link inline-flex min-h-11 items-center rounded-lg border border-[var(--color-line)] px-3 py-2 text-sm text-[var(--color-ink)] hover:bg-[var(--color-paper-warm)]">
            {title}
          </a>
        ))}
      </nav>

      <EinstellungenFormular
        settings={settings}
        stripeSdkInstalled={sdkInstalled}
        stripeEnvSet={stripeCfg.ready}
      />
    </div>
  );
}
