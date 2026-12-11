"use client";

import { useActionState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { adminPasswortVergessenAction } from "./actions";

export default function AdminPasswortVergessenPage() {
  const [state, action, pending] = useActionState(adminPasswortVergessenAction, null);
  return (
    <AuthShell eyebrow="Admin" titel="Забыли пароль?" footer={<Link href="/login">← Ко входу</Link>}>
      {state?.ok ? (
        <p role="status">Запрос принят. Проверьте почту и папку «Спам». Если письмо не пришло, повторите запрос позже или обратитесь к администратору. Ссылка для сброса действует 1 час.</p>
      ) : (
        <form action={action} className="space-y-5">
          <p>Введите e-mail вашего аккаунта администратора.</p>
          {state?.fehler && <p role="alert">{state.fehler}</p>}
          <Input label="E-mail" name="email" type="email" required autoComplete="email" />
          <Button type="submit" loading={pending} disabled={pending} className="w-full justify-center">Отправить ссылку</Button>
        </form>
      )}
    </AuthShell>
  );
}
