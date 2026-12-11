"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Trash2, Plug, CheckCircle2, AlertCircle, Eye, EyeOff, Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { kiKeySpeichernAction, kiKeyLoeschenAction, kiKeyTestenAction } from "./actions";
import type { KiKeyStatus } from "@/lib/db/ki-einstellungen";

const QUELLE_LABEL: Record<KiKeyStatus["quelle"], string> = {
  db:    "сохранён в админке",
  env:   "из переменной окружения (ENV)",
  keine: "не задан",
};

export function KiEinstellungenFormular({ status }: { status: KiKeyStatus }) {
  const router = useRouter();
  const [key, setKey]   = useState("");
  const [show, setShow] = useState(false);
  const [savePending, startSave] = useTransition();
  const [delPending,  startDel]  = useTransition();
  const [testPending, startTest] = useTransition();
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const save = () => {
    setMsg(null);
    startSave(async () => {
      const r = await kiKeySpeichernAction(key);
      if (!r.ok) { setMsg({ type: "err", text: r.error ?? "Ошибка" }); return; }
      setKey("");
      setMsg({ type: "ok", text: "Ключ сохранён. ИИ-функции теперь используют его." });
      router.refresh();
    });
  };

  const loeschen = () => {
    if (!confirm("Удалить сохранённый ключ? ИИ откатится на ENV (если задан).")) return;
    setMsg(null);
    startDel(async () => {
      const r = await kiKeyLoeschenAction();
      if (!r.ok) { setMsg({ type: "err", text: r.error ?? "Ошибка" }); return; }
      setMsg({ type: "ok", text: "Ключ удалён." });
      router.refresh();
    });
  };

  const testen = () => {
    setMsg(null);
    startTest(async () => {
      const r = await kiKeyTestenAction();
      setMsg({ type: r.ok ? "ok" : "err", text: r.message });
    });
  };

  return (
    <div className="space-y-5">
      {/* Status */}
      <div
        className={`flex items-start gap-3 p-4 ${status.gesetzt ? "settings-success" : "settings-danger"}`}
      >
        {status.gesetzt
          ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "#52663F" }} />
          : <AlertCircle  className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "var(--color-vintage-burgundy)" }} />}
        <div className="text-sm font-sans">
          {status.gesetzt ? (
            <p style={{ color: "var(--color-ink)" }}>
              Ключ задан · <span style={{ color: "var(--color-ink-mute)" }}>{QUELLE_LABEL[status.quelle]}</span>
              {status.maskiert && (
                <span className="ml-2 font-mono text-xs" style={{ color: "var(--color-ink-mute)" }}>{status.maskiert}</span>
              )}
            </p>
          ) : (
            <p style={{ color: "var(--color-vintage-burgundy)" }}>
              Ключ не задан — ассистент и ИИ-заполнение товаров не работают, пока не введёте ключ.
            </p>
          )}
        </div>
      </div>

      {/* Eingabe */}
      <section
        className="settings-panel p-5 space-y-4"
      >
        <div>
          <label className="settings-label block mb-2">
            DeepSeek API-ключ
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                type={show ? "text" : "password"}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder={status.gesetzt ? "Введите новый ключ для замены…" : "sk-…"}
                autoComplete="off"
                spellCheck={false}
                className="field-input pr-10 text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 row-action"
                aria-label={show ? "Скрыть" : "Показать"}
              >
                {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <Button variant="step" onClick={save} loading={savePending} disabled={key.trim().length < 10}>
              Сохранить
            </Button>
          </div>
          <p className="text-[11px] font-sans mt-2" style={{ color: "var(--color-ink-mute)" }}>
            Получить ключ: <span className="font-mono">platform.deepseek.com</span> → API Keys. Сохраняется в базе (не в коде).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3" style={{ borderTop: "1px solid var(--color-line)" }}>
          <button
            type="button"
            onClick={testen}
            disabled={testPending || !status.gesetzt}
            className="btn-step btn-step--secondary"
          >
            {testPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plug className="w-3.5 h-3.5" />}
            Проверить соединение
          </button>
          {status.quelle === "db" && (
            <button
              type="button"
              onClick={loeschen}
              disabled={delPending}
              className="btn-step btn-step--secondary"
              style={{ color: "var(--color-vintage-burgundy)" }}
            >
              {delPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Удалить
            </button>
          )}
        </div>
      </section>

      {/* Meldung */}
      {msg && (
        <div
          className={`flex items-start gap-2.5 px-4 py-3 text-sm font-sans ${msg.type === "ok" ? "settings-success" : "settings-danger"}`}
          style={{
            color:        msg.type === "ok" ? "#52663F" : "var(--color-burgundy, #8B1E2D)",
          }}
        >
          {msg.type === "ok"
            ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            : <AlertCircle  className="w-4 h-4 mt-0.5 shrink-0" />}
          <span className="break-words">{msg.text}</span>
        </div>
      )}

      <p className="text-[11px] font-sans leading-relaxed" style={{ color: "var(--color-ink-mute)" }}>
        Этот ключ используют: чат-ассистент на сайте и «Заполнить с ИИ» при добавлении/редактировании
        товаров. Если ключ был где-то показан открыто — сгенерируйте новый на platform.deepseek.com.
      </p>
    </div>
  );
}
