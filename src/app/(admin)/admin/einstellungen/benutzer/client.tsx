"use client";

import { useState, useActionState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle, UserPlus, KeyRound, Shield, Loader2, AlertCircle } from "lucide-react";
import { Input }   from "@/components/ui/input";
import { Select }  from "@/components/ui/select";
import { Button }  from "@/components/ui/button";
import {
  benutzerAnlegenAction, benutzerStatusAction,
  benutzerPasswortResetAction, benutzerRolleAction,
  type ActionResult,
} from "./actions";
import type { Benutzer, BenutzerRolle } from "@/lib/db/benutzer";

interface Props { users: Benutzer[]; currentUserId: string }

function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let p = "";
  for (let i = 0; i < 14; i++) p += chars[Math.floor(Math.random() * chars.length)];
  return p;
}

export function BenutzerVerwaltungClient({ users, currentUserId }: Props) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(benutzerAnlegenAction, null);
  const [actionPending, startAction] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);

  const refresh = () => router.refresh();

  const callAction = (fn: () => Promise<ActionResult>) => {
    setActionError(null);
    startAction(async () => {
      const r = await fn();
      if (!r.ok) setActionError(r.error);
      else refresh();
    });
  };

  return (
    <div className="space-y-6">

      {/* New User Form (toggleable) */}
      <section className="settings-panel p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 18, color: "var(--color-ink)" }}>Новый администратор</h2>
          <Button size="sm" variant={showForm ? "step-secondary" : "step"} onClick={() => setShowForm(!showForm)}
                  icon={<UserPlus className="w-3.5 h-3.5" />}>
            {showForm ? "Отмена" : "Добавить"}
          </Button>
        </div>

        {state?.ok === true && state.message && (
          <div className="settings-success flex items-center gap-2 px-4 py-3 text-sm" style={{ color: "var(--color-vintage-forest)" }}>
            <CheckCircle2 className="w-4 h-4" /> {state.message}
          </div>
        )}
        {state?.ok === false && (
          <div className="settings-danger flex items-center gap-2 px-4 py-3 text-sm" style={{ color: "var(--color-vintage-burgundy)" }}>
            <AlertCircle className="w-4 h-4" /> {state.error}
          </div>
        )}

        {showForm && (
          <form action={action} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input tone="app" label="Имя" name="name" required placeholder="Имя Фамилия" />
              <Input tone="app" label="E-Mail" name="email" type="email" required placeholder="admin@galeriederzeit.com" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4">
              <Select tone="app" label="Роль" name="rolle" defaultValue="admin"
                      options={[
                        { value: "admin",      label: "Admin"      },
                        { value: "superadmin", label: "Superadmin" },
                      ]} />
              <p className="text-xs flex md:items-end pb-1 leading-relaxed" style={{ color: "var(--color-ink-mute)" }}>
                Пользователь получит письмо со ссылкой для установки пароля
                (действительна 24&nbsp;часа). Пароль не задаётся вручную.
              </p>
            </div>
            <Button variant="step" type="submit" loading={pending}>
              Создать и отправить письмо
            </Button>
          </form>
        )}
      </section>

      {/* Action-Feedback (für inline-Aktionen unten) */}
      {actionError && (
        <div className="settings-danger flex items-center gap-2 px-4 py-3 text-sm" style={{ color: "var(--color-vintage-burgundy)" }}>
          <AlertCircle className="w-4 h-4" /> {actionError}
        </div>
      )}

      {/* Mobile: Karten — Rolle/Aktionen direkt erreichbar (statt horizontal
          scrollender Tabelle, deren Steuerung sonst rechts aus dem Bild läuft). */}
      <div className="md:hidden space-y-3">
        {users.map(u => (
          <div key={u.id}
               className="settings-panel p-4 space-y-3"
               style={{ opacity: u.aktiv ? 1 : 0.6 }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium truncate" style={{ color: "var(--color-ink)" }}>
                  {u.name ?? "—"}
                  {u.id === currentUserId && <span className="ml-2 text-xs" style={{ color: "var(--color-coral)" }}>(вы)</span>}
                </p>
                <p className="text-xs truncate" style={{ color: "var(--color-ink-mute)" }}>{u.email}</p>
              </div>
              {u.aktiv ? (
                <span className="chip chip-success shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Активен
                </span>
              ) : (
                <span className="chip chip-muted shrink-0">
                  <XCircle className="w-3.5 h-3.5" /> Деакт.
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 pt-3" style={{ borderTop: "1px solid var(--color-line)" }}>
              {u.id === currentUserId ? (
                <span className="settings-label">{u.rolle}</span>
              ) : (
                <select defaultValue={u.rolle}
                        onChange={(e) => callAction(() => benutzerRolleAction(u.id, e.target.value as BenutzerRolle))}
                        disabled={actionPending}
                        className="field-input max-w-36 text-xs px-2 py-1.5">
                  <option value="admin">Admin</option>
                  <option value="superadmin">Superadmin</option>
                </select>
              )}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    const pw = prompt(`Новый пароль для ${u.email} (мин. 10 символов):`, generatePassword());
                    if (pw && pw.length >= 10) callAction(() => benutzerPasswortResetAction(u.id, pw));
                  }}
                  disabled={actionPending}
                  title="Сбросить пароль"
                  className="row-action">
                  <KeyRound className="w-4 h-4" />
                </button>
                {u.id !== currentUserId && (
                  <button
                    onClick={() => callAction(() => benutzerStatusAction(u.id, !u.aktiv))}
                    disabled={actionPending}
                    title={u.aktiv ? "Деактивировать" : "Активировать"}
                    className="row-action">
                    {actionPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop: Tabelle */}
      <div className="hidden md:block data-table-wrap">
        <table className="data-table min-w-[640px]">
          <thead>
            <tr>
              <th className="text-left">Имя</th>
              <th className="text-left">E-Mail</th>
              <th className="text-left w-32">Роль</th>
              <th className="center w-24">Статус</th>
              <th className="num">Действия</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id} className={!u.aktiv ? "opacity-60" : ""}>
                <td className="strong">
                  {u.name ?? "—"}
                  {u.id === currentUserId && (
                    <span className="ml-2 text-xs" style={{ color: "var(--color-coral)" }}>(вы)</span>
                  )}
                </td>
                <td className="muted">{u.email}</td>
                <td>
                  {u.id === currentUserId ? (
                    <span className="settings-label">{u.rolle}</span>
                  ) : (
                    <select defaultValue={u.rolle}
                            onChange={(e) => callAction(() => benutzerRolleAction(u.id, e.target.value as BenutzerRolle))}
                            className="field-input text-xs px-2 py-1 max-w-32">
                      <option value="admin">Admin</option>
                      <option value="superadmin">Superadmin</option>
                    </select>
                  )}
                </td>
                <td className="center">
                  {u.aktiv ? (
                    <span className="chip chip-success">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Активен
                    </span>
                  ) : (
                    <span className="chip chip-muted">
                      <XCircle className="w-3.5 h-3.5" /> Деактивирован
                    </span>
                  )}
                </td>
                <td className="num">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => {
                        const pw = prompt(`Новый пароль для ${u.email} (мин. 10 символов):`, generatePassword());
                        if (pw && pw.length >= 10) {
                          callAction(() => benutzerPasswortResetAction(u.id, pw));
                        }
                      }}
                      disabled={actionPending}
                      title="Сбросить пароль"
                      className="row-action">
                      <KeyRound className="w-4 h-4" />
                    </button>
                    {u.id !== currentUserId && (
                      <button
                        onClick={() => callAction(() => benutzerStatusAction(u.id, !u.aktiv))}
                        disabled={actionPending}
                        title={u.aktiv ? "Деактивировать" : "Активировать"}
                        className="row-action">
                        {actionPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
