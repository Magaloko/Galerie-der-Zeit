import { getModuleBase } from "@/lib/module-base-server";
import { EmailHealthBanner } from "@/components/produkte/email-health-banner";
import { SettingsRow } from "@/components/einstellungen/settings-row";
import {
  Shield, ShieldCheck, ToggleLeft, Activity, ChevronDown,
  Palette, MessageSquareText, Sparkles, Send, Receipt, LayoutGrid, ListTree, CreditCard,
  Link2, RadioTower, SplitSquareHorizontal,
} from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

const labelStyle = { letterSpacing: "0.18em", color: "var(--color-ink-mute)" } as const;

export default async function GlobaleEinstellungenPage() {
  const base = await getModuleBase();

  return (
    <div className="settings-overview space-y-5 max-w-2xl">
      <header className="hidden lg:block">
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Store Management
        </p>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          Settings
        </h1>
      </header>

      <EmailHealthBanner />

      <section className="space-y-2" aria-labelledby="settings-shop">
        <h2 id="settings-shop" className="text-[11px] uppercase font-medium" style={labelStyle}>Store & Sales</h2>
        <div className="settings-list">
          <SettingsRow href={`${base}/einstellungen/firma`} icon={Receipt} title="Company & Payouts" desc="Legal details, invoicing, and payouts" />
          <SettingsRow href={`${base}/einstellungen/zahlungen`} icon={CreditCard} title="Payment Methods" desc="Stripe, PayPal, bank transfer, cash" />
          <SettingsRow href={`${base}/einstellungen/module`} icon={ToggleLeft} title="Store Mode" desc="Showcase, cart, and storefront features" />
        </div>
      </section>

      <section className="space-y-2" aria-labelledby="settings-website">
        <h2 id="settings-website" className="text-[11px] uppercase font-medium" style={labelStyle}>Storefront & Website</h2>
        <div className="settings-list">
          <SettingsRow href={`${base}/einstellungen/design`} icon={Palette} title="Design & Brand" desc="Colors, logo, and site styling" />
          <SettingsRow href={`${base}/einstellungen/marketing`} icon={MessageSquareText} title="Copy & Banners" desc="Homepage hero and promotional copy" />
          <SettingsRow href={`${base}/einstellungen/links`} icon={Link2} title="Contacts & /links" desc="WhatsApp, Telegram, and social links" />
        </div>
      </section>

      <section className="space-y-2" aria-labelledby="settings-communication">
        <h2 id="settings-communication" className="text-[11px] uppercase font-medium" style={labelStyle}>Telegram & AI</h2>
        <div className="settings-list">
          <SettingsRow href={`${base}/einstellungen/telegram`} icon={Send} title="Telegram Bot" desc="Bot, welcome message, and notifications" />
          <SettingsRow href={`${base}/einstellungen/ki`} icon={Sparkles} title="AI Assistant" desc="DeepSeek and API key for product copy" />
        </div>
      </section>

      <section className="space-y-2" aria-labelledby="settings-access">
        <h2 id="settings-access" className="text-[11px] uppercase font-medium" style={labelStyle}>Access & Security</h2>
        <div className="settings-list">
          <SettingsRow href={`${base}/einstellungen/benutzer`} icon={Shield} title="Administrators" desc="Team members, roles, and passwords" />
          <SettingsRow href={`${base}/einstellungen/2fa`} icon={ShieldCheck} title="Two-Factor Auth (2FA)" desc="Two-factor login protection" />
        </div>
      </section>

      <details className="settings-details">
        <summary className="settings-row settings-summary cursor-pointer">
          <span className="settings-row__body">
            <span className="settings-row__title">Advanced Settings</span>
            <span className="settings-row__desc">Menu, sections, system health, channels</span>
          </span>
          <ChevronDown className="settings-row__chev settings-summary__chev" />
        </summary>
        <div className="settings-list mt-2">
          <SettingsRow href={`${base}/einstellungen/bereiche`} icon={LayoutGrid} title="Admin Sections" desc="Toggle visible sections in the panel" />
          <SettingsRow href={`${base}/einstellungen/menu`} icon={ListTree} title="Menu Order" desc="Groups and labels for the mobile menu" />
          <SettingsRow href={`${base}/einstellungen/system`} icon={Activity} title="System Health" desc="Database, email, and media storage" />
          <SettingsRow href={`${base}/produkte/modell`} icon={SplitSquareHorizontal} title="Product Variants" desc="Product options and collections" />
          <SettingsRow href={`${base}/commerce`} icon={RadioTower} title="Sales Channels" desc="Price lists and channels" />
        </div>
      </details>
    </div>
  );
}
