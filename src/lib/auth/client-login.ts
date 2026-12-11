"use client";

import { signIn } from "next-auth/react";

export type ClientLoginResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

const LOGIN_ERROR = "Неверный e-mail или пароль — либо аккаунт не активирован.";

export async function credentialsClientLogin(
  form: HTMLFormElement,
  fallback: string
): Promise<ClientLoginResult> {
  const formData = new FormData(form);
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const redirectTo = `/post-login?fallback=${encodeURIComponent(fallback)}`;

  const result = await signIn("credentials", {
    email,
    password,
    redirect: false,
    redirectTo,
  });

  if (!result || result.error || result.status >= 400) {
    return { ok: false, error: LOGIN_ERROR };
  }

  return { ok: true, url: result.url || redirectTo };
}
