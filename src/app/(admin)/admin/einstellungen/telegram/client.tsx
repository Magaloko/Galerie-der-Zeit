"use client";

import { useState, useActionState, useTransition } from "react";
import { CheckCircle2, AlertCircle, Send, RefreshCw, Unlink, Loader2 } from "lucide-react";
import { Input }  from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  telegramVerbindenAction, telegramTrennenAction, telegramWebhookCheckAction,
  telegramWebhookNeuRegistrierenAction,
  type ActionResult,
} from "./actions";

interface Props {
  verbunden:  boolean;
  username:   string | null;
  webhookUrl: string | null;
}

export function TelegramSetupClient({ verbunden, username, webhookUrl }: Props) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    telegramVerbindenAction, null
  );
  const [actionPending, startAction] = useTransition();
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const runCheck = () => {
    setActionMsg(null); setActionErr(null);
    startAction(async () => {
      const r = await telegramWebhookCheckAction();
      if (r.ok) setActionMsg(r.message ?? "OK");
      else setActionErr(r.error);
    });
  };

  const runTrennen = () => {
    if (!confirm("Отключить бота? Webhook будет удалён, существующие лиды сохранятся.")) return;
    setActionMsg(null); setActionErr(null);
    startAction(async () => {
      const r = await telegramTrennenAction();
      if (r.ok) setActionMsg(r.message ?? "Отключён");
      else setActionErr(r.error);
    });
  };

  const runReReg = () => {
    setActionMsg(null); setActionErr(null);
    startAction(async () => {
      const r = await telegramWebhookNeuRegistrierenAction();
      if (r.ok) setActionMsg(r.message ?? "OK");
      else setActionErr(r.error);
    });
  };

  return (
    <div className="space-y-4">
      {/* Verbindungs-Status */}
      {verbunden ? (
        <section className="settings-success p-5 space-y-3">
          <div className="flex items-center gap-2 font-sans" style={{ color: "var(--color-vintage-forest)" }}>
            <CheckCircle2 className="w-5 h-5" />
            <strong>Бот подключён</strong>
            {username && <span style={{ color: "var(--color-ink-mute)" }}>· @{username}</span>}
          </div>
          {webhookUrl && (
            <div className="text-xs font-mono p-2 break-all" style={{ color: "var(--color-ink-mute)", background: "var(--color-app-surface)", borderRadius: "var(--radius-app)" }}>
              Webhook: {webhookUrl}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="step-secondary" onClick={runCheck} loading={actionPending}
                    icon={<RefreshCw className="w-3.5 h-3.5" />}>
              Проверить статус webhook
            </Button>
            <Button size="sm" variant="step-secondary" onClick={runReReg} loading={actionPending}
                    icon={<Send className="w-3.5 h-3.5" />}>
              Перерегистрировать webhook
            </Button>
            <Button size="sm" variant="danger" onClick={runTrennen}
                    icon={<Unlink className="w-3.5 h-3.5" />}>
              Отключить бота
            </Button>
          </div>
        </section>
      ) : (
        <section className="settings-panel p-5 space-y-4">
          <h3 style={{ fontFamily: "var(--font-display)", fontSize: 18, color: "var(--color-ink)" }}>Подключить бота</h3>
          <form action={action} className="space-y-3">
            <Input
              tone="app"
              label="Токен бота (от BotFather)"
              name="token"
              type="password"
              required
              placeholder="123456789:ABCdefGhIjKlMnOpQrStUvWxYz1234567890"
              hint="Сохраняется безопасно. Используется только как серверный секрет."
            />
            <Button type="submit" variant="step" loading={pending} icon={<Send className="w-3.5 h-3.5" />}>
              Подключить и установить webhook
            </Button>
          </form>
        </section>
      )}

      {/* Feedback */}
      {(state?.ok === true || actionMsg) && (
        <div className="settings-success flex items-start gap-2 px-4 py-3 text-sm whitespace-pre-line" style={{ color: "var(--color-vintage-forest)" }}>
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{actionMsg ?? (state?.ok ? state.message : "") ?? ""}</span>
        </div>
      )}
      {(state?.ok === false || actionErr) && (
        <div className="settings-danger flex items-start gap-2 px-4 py-3 text-sm" style={{ color: "var(--color-vintage-burgundy)" }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{actionErr ?? (state?.ok === false ? state.error : "")}</span>
        </div>
      )}

      {actionPending && (
        <div className="flex items-center gap-2 text-xs" style={{ color: "var(--color-ink-mute)" }}>
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> выполняется …
        </div>
      )}
    </div>
  );
}
