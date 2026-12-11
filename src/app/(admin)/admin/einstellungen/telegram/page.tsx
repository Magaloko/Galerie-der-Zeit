import { getModuleBase } from "@/lib/module-base-server";
import Link from "next/link";
import { query } from "@/lib/db";
import { TelegramSetupClient } from "./client";
import { AdminSelfLink } from "./self-link-client";
import { WelcomeImageClient } from "./welcome-image-client";
import { BackLink } from "@/components/ui/back-link";
import { getSiteUrl } from "@/lib/site-url";
import { Send } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Telegram-бот" };
export const dynamic = "force-dynamic";

interface KontoData {
  id:         number;
  username:   string | null;
  account_id: string | null;
  webhook_verify_token: string | null;
  aktiv:      boolean;
  erstellt_am: string;
}

export default async function TelegramSetupPage() {
  const base = await getModuleBase();
  const r = await query<KontoData>(
    `SELECT id, username, account_id, webhook_verify_token, aktiv, erstellt_am
     FROM sebo.kanal_konten
     WHERE kanal = 'telegram'
     ORDER BY id DESC LIMIT 1`
  );
  const konto = r.rows[0] ?? null;
  const baseUrl = getSiteUrl();
  const webhookUrl = konto?.webhook_verify_token
    ? `${baseUrl.replace(/\/$/, "")}/api/telegram/webhook/${konto.webhook_verify_token}`
    : null;

  return (
    <div className="max-w-3xl space-y-5">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>

      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Каналы
        </p>
        <h1 className="flex items-center gap-2" style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          <Send className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
          Telegram-бот
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Входящие сообщения Telegram-боту автоматически попадают во входящие как лиды.
        </p>
      </header>

      {/* Setup-Anleitung */}
      <section className="settings-panel p-5 space-y-3">
        <h2 style={{ fontFamily: "var(--font-display)", fontSize: 18, color: "var(--color-ink)" }}>Настройка за 5 минут</h2>
        <ol className="text-sm space-y-2 list-decimal pl-5" style={{ color: "var(--color-ink)" }}>
          <li>Откройте Telegram → найдите <code className="bg-[var(--color-bone)] px-1.5 py-0.5 text-xs">@BotFather</code> → начните чат</li>
          <li>Отправьте команду <code className="bg-[var(--color-bone)] px-1.5 py-0.5 text-xs">/newbot</code> и следуйте инструкциям (название бота, username)</li>
          <li>BotFather выдаст <strong>HTTP API Token</strong> (формат: <code className="bg-[var(--color-bone)] px-1.5 py-0.5 text-xs">123456:ABC...</code>)</li>
          <li>Вставьте токен ниже → «Подключить» → мы проверим его и автоматически установим webhook</li>
          <li>Готово — отправьте боту тестовое сообщение, оно должно появиться в <Link href={`${base}/leads?quelle=telegram`} className="underline" style={{ color: "var(--color-coral)" }}>/admin/leads</Link></li>
        </ol>
      </section>

      <TelegramSetupClient
        verbunden={konto?.aktiv === true}
        username={konto?.username ?? null}
        webhookUrl={webhookUrl}
      />

      {/* Persönliche Admin-Verknüpfung — Notifications + Admin-Mini-App */}
      {konto?.aktiv && <AdminSelfLink />}

      {/* Welcome-Bild der /start-Begrüßung */}
      {konto?.aktiv && <WelcomeImageClient />}
    </div>
  );
}
