"use client";

import { useActionState, useState, useTransition, useEffect } from "react";
import QRCode from "qrcode";
import { Loader2, ShieldCheck, ShieldOff, Copy, Check } from "lucide-react";
import {
  getAdmin2faStatus,
  startAdmin2faSetup,
  activateAdmin2fa,
  disableAdmin2fa,
  type SetupState,
} from "./actions";

export default function Admin2faPage() {
  const [status, setStatus] = useState<{ enabled: boolean; setupPending: boolean }>({ enabled: false, setupPending: false });
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [setupSecret, setSetupSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [activateState, activateAction] = useActionState(activateAdmin2fa, {});

  useEffect(() => {
    startTransition(async () => {
      const s = await getAdmin2faStatus();
      setStatus(s);
    });
  }, []);

  async function startSetup() {
    startTransition(async () => {
      const res = await startAdmin2faSetup();
      if (res.qrUri) {
        const dataUrl = await QRCode.toDataURL(res.qrUri, { width: 240, margin: 2 });
        setQrDataUrl(dataUrl);
      }
      if (res.secret) setSetupSecret(res.secret);
      if (res.error) alert(res.error);
    });
  }

  function copySecret() {
    if (!setupSecret) return;
    navigator.clipboard.writeText(setupSecret).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  async function disable() {
    if (!confirm("Отключить 2FA? Это снизит безопасность аккаунта.")) return;
    startTransition(async () => {
      const res = await disableAdmin2fa();
      if (res.success) {
        setStatus({ enabled: false, setupPending: false });
        setQrDataUrl(null);
        setSetupSecret(null);
      }
      if (res.error) alert(res.error);
    });
  }

  if (status.enabled) {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-vintage-sand/40">
          <ShieldCheck className="w-6 h-6 text-green-600" />
          <h1 className="font-serif text-2xl text-vintage-cream">Двухфакторная аутентификация включена</h1>
        </div>
        <p className="text-sm text-vintage-dust">
          При входе в админ-панель требуется код из приложения-аутентификатора (Google Authenticator, Authy, 2FAS и др.).
        </p>
        <button
          onClick={disable}
          disabled={isPending}
          className="btn-coral btn-coral-lg inline-flex items-center gap-2"
        >
          {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          <ShieldOff className="w-4 h-4" /> Отключить 2FA
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div className="pb-4 border-b border-vintage-sand/40">
        <h1 className="font-serif text-2xl text-vintage-cream">Настройка 2FA</h1>
        <p className="text-sm text-vintage-dust mt-1">
          Обязательна для всех администраторов платформы.
        </p>
      </div>

      {!qrDataUrl ? (
        <button
          onClick={startSetup}
          disabled={isPending}
          className="btn-coral btn-coral-lg inline-flex items-center gap-2"
        >
          {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          <ShieldCheck className="w-4 h-4" /> Включить 2FA
        </button>
      ) : (
        <div className="space-y-6">
          <div className="p-4 bg-white inline-block" style={{ borderRadius: "var(--radius-card)" }}>
            {qrDataUrl && <img src={qrDataUrl} alt="QR-код 2FA" className="w-60 h-60" />}
          </div>

          <div className="space-y-2">
            <p className="text-sm text-vintage-dust">Если не удаётся отсканировать QR-код, введите секрет вручную:</p>
            <div className="flex items-center gap-2">
              <code className="font-mono text-sm bg-vintage-brown/40 px-3 py-2 flex-1 break-all text-vintage-cream">
                {setupSecret}
              </code>
              <button
                type="button"
                onClick={copySecret}
                className="p-2"
                style={{ color: "var(--color-coral)" }}
                title="Копировать"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <form action={activateAction} className="space-y-4">
            <label className="block">
              <span className="block mb-1.5 text-[10px] uppercase font-medium" style={{ letterSpacing: "0.22em", color: "var(--color-ink-soft)" }}>
                Код из приложения
              </span>
              <input
                name="code"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                placeholder="000000"
                className="auth-input text-center tracking-[0.5em] font-mono"
              />
            </label>

            {activateState.error && (
              <div className="px-4 py-3 text-sm" style={{ background: "rgba(232,112,58,0.08)", border: "1px solid rgba(232,112,58,0.35)", color: "var(--color-coral-deep)" }}>
                {activateState.error}
              </div>
            )}

            {activateState.success && activateState.backupCodes && (
              <div className="p-4" style={{ background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.35)" }}>
                <p className="font-medium text-green-700 mb-2">{activateState.success}</p>
                <p className="text-sm text-vintage-dust mb-2">Сохраните резервные коды в безопасном месте (каждый код одноразовый):</p>
                <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                  {activateState.backupCodes.map((c) => (
                    <div key={c} className="bg-white/10 px-2 py-1 rounded">{c}</div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isPending}
              className="btn-coral btn-coral-lg w-full inline-flex items-center justify-center gap-2"
            >
              {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Активировать 2FA
            </button>
          </form>
        </div>
      )}

      <style>{`
        .auth-input {
          width: 100%;
          min-height: 48px;
          padding: 12px 14px;
          background: var(--color-bone);
          border: 1px solid var(--color-line);
          color: var(--color-ink);
          font-family: var(--font-sans);
          font-size: 15px;
          line-height: 1.4;
          border-radius: 0;
          transition: border-color 150ms ease;
          touch-action: manipulation;
        }
        .auth-input::placeholder { color: var(--color-ink-mute); font-style: italic; }
        .auth-input:focus { outline: none; border-color: var(--color-coral); }
        .auth-input:disabled { opacity: 0.5; }
      `}</style>
    </div>
  );
}
