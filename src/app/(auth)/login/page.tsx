"use client";

import { useActionState, useEffect, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { loginAction } from "./actions";
import { SocialLogin } from "@/components/auth/social-login";
import { AuthShell } from "@/components/auth/auth-shell";

export default function LoginPage() {
  const [state, formAction, isPending] = useActionState(loginAction, null);
  const [showTotp, setShowTotp] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (state && state.requiresTotp) {
      setShowTotp(true);
    }
  }, [state]);

  return (
    <AuthShell eyebrow="Admin" titel={showTotp ? "Двухфакторная аутентификация" : "Вход"}>
      <SocialLogin />
      <p className="mt-6 mb-3 text-sm">Вход с паролем — резервный способ</p>
      <form
        action={formAction}
        className="space-y-4"
        style={{ touchAction: "manipulation" }}
      >
        {!showTotp ? (
          <>
            <FormField label="E-mail">
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                disabled={isPending}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@galeriederzeit.com"
                className="auth-input"
              />
            </FormField>

            <FormField label="Пароль">
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                disabled={isPending}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="auth-input"
              />
            </FormField>
          </>
        ) : (
          <>
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="password" value={password} />
            <div className="flex items-center gap-2 text-sm" style={{ color: "var(--color-ink-soft)" }}>
              <ShieldCheck className="w-4 h-4" />
              Введите код из приложения-аутентификатора или резервный код.
            </div>
            <FormField label="Код 2FA">
              <input
                id="totpCode"
                name="totpCode"
                type="text"
                inputMode="text"
                pattern="[0-9]{6}|[A-Za-z0-9_\-]{8}"
                maxLength={8}
                required
                autoComplete="one-time-code"
                disabled={isPending}
                placeholder="000000"
                className="auth-input text-center tracking-[0.5em] font-mono"
              />
            </FormField>
          </>
        )}

        {state?.error && (
          <div
            role="alert"
            className="px-4 py-3 text-sm"
            style={{
              background: "rgba(232,112,58,0.08)",
              border:     "1px solid rgba(232,112,58,0.35)",
              color:      "var(--color-coral-deep, #A53E26)",
            }}
          >
            {state.error}
          </div>
        )}

        <button
          type="submit"
          disabled={isPending || !hydrated}
          className="btn-coral btn-coral-lg w-full"
          style={{
            minHeight:               48,
            touchAction:             "manipulation",
            WebkitTapHighlightColor: "transparent",
          }}
        >
          {isPending ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> {showTotp ? "Проверка…" : "Вход…"}</>
          ) : (
            showTotp ? "Подтвердить" : "Войти"
          )}
        </button>

        {showTotp && (
          <button
            type="button"
            onClick={() => setShowTotp(false)}
            className="w-full text-sm"
            style={{ color: "var(--color-ink-soft)" }}
          >
            ← Назад к e-mail / паролю
          </button>
        )}
      </form>
      <a href="/passwort-vergessen" className="block mt-4 text-sm underline">Забыли пароль?</a>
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
    </AuthShell>
  );
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span
        className="block mb-1.5 text-[10px] uppercase font-medium"
        style={{ letterSpacing: "0.22em", color: "var(--color-ink-soft)" }}
      >
        {label}
      </span>
      {children}
    </label>
  );
}
