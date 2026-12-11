"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles, Send, Loader2, ExternalLink, AlertCircle } from "lucide-react";

interface ActionCard {
  type: "product" | "info";
  title: string;
  subtitle?: string;
  href?: string;
  badge?: string;
}

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  cards?: ActionCard[];
}

const STARTER_PROMPTS = [
  "Сводка по магазину сейчас",
  "Как быстро добавить товар с ИИ?",
  "Как удалить товар?",
  "Найди товар GDT000046",
];

export function AdminAssistantClient() {
  const pathname = usePathname();
  const base = pathname?.startsWith("/app") ? "/app" : "/admin";
  const [messages, setMessages] = useState<UiMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Привет! Я ваш личный админ-ассистент Galerie der Zeit (посетители витрины меня не видят). Подскажу, как что-то сделать в приложении, покажу живую сводку, найду товар по GDT-номеру, скрою/покажу товар или обновлю курс €.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;
    setError(null);
    setInput("");

    const userMsg: UiMessage = { id: crypto.randomUUID(), role: "user", content: text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setLoading(true);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);

    try {
      const res = await fetch("/api/admin/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          base,
          messages: nextHistory
            .filter((m) => m.id !== "welcome")
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Не удалось получить ответ");

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.reply ?? "Готово.",
          cards: Array.isArray(data.cards) ? data.cards : undefined,
        },
      ]);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка соединения");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-3 min-h-[calc(100dvh-160px)]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="w-9 h-9 flex items-center justify-center shrink-0"
            style={{
              borderRadius: "var(--radius-app)",
              background: "color-mix(in srgb, var(--color-coral) 14%, var(--color-paper-warm))",
              color: "var(--color-coral)",
            }}
          >
            <Sparkles className="w-4 h-4" />
          </span>
          <div>
            <h1 className="font-serif text-lg leading-tight" style={{ color: "var(--color-ink)" }}>
              Админ-ассистент
            </h1>
            <p className="text-[11px]" style={{ color: "var(--color-ink-mute)" }}>
              Только для вас · подсказки и быстрые действия
            </p>
          </div>
        </div>
      </div>

      {/* Starter Chips */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => sendMessage(prompt)}
            className="shrink-0 min-h-[34px] px-3 text-xs font-medium border transition-colors hover:opacity-85 disabled:opacity-40"
            style={{
              borderRadius: 999,
              background: "var(--color-app-surface)",
              borderColor: "var(--color-line)",
              color: "var(--color-ink-soft)",
            }}
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Messages */}
      <div
        className="flex-1 overflow-y-auto p-3.5 space-y-3 border"
        style={{
          borderRadius: "var(--radius-app)",
          background: "var(--color-app-surface)",
          borderColor: "var(--color-line)",
        }}
      >
        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"} gap-2`}>
            <div
              className="max-w-[88%] px-3.5 py-2.5 text-sm whitespace-pre-wrap leading-relaxed"
              style={{
                borderRadius: "var(--radius-app)",
                background: m.role === "user" ? "var(--color-ink)" : "var(--color-paper-warm)",
                color: m.role === "user" ? "var(--color-paper)" : "var(--color-ink)",
              }}
            >
              {m.content}
            </div>

            {m.cards && m.cards.length > 0 && (
              <div className="w-full max-w-[92%] space-y-1.5">
                {m.cards.map((c, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 px-3 py-2 border text-xs"
                    style={{
                      borderRadius: "var(--radius-app)",
                      background: "var(--color-paper)",
                      borderColor: "var(--color-line)",
                    }}
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate" style={{ color: "var(--color-ink)" }}>
                        {c.title}
                      </p>
                      {c.subtitle && (
                        <p className="text-[11px]" style={{ color: "var(--color-ink-mute)" }}>
                          {c.subtitle}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {c.badge && (
                        <span
                          className="px-2 py-0.5 text-[10px] font-medium"
                          style={{
                            borderRadius: 999,
                            background: "var(--color-paper-warm)",
                            color: "var(--color-ink-soft)",
                          }}
                        >
                          {c.badge}
                        </span>
                      )}
                      {c.href && (
                        <Link
                          href={c.href}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium"
                          style={{
                            borderRadius: "var(--radius-app)",
                            background: "var(--color-coral)",
                            color: "#fff",
                          }}
                        >
                          Открыть <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs" style={{ color: "var(--color-ink-mute)" }}>
            <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: "var(--color-coral)" }} />
            Думаю и проверяю данные…
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div
          className="flex items-center gap-2 px-3 py-2 text-xs border"
          style={{
            borderRadius: "var(--radius-app)",
            background: "color-mix(in srgb, var(--color-vintage-burgundy) 10%, transparent)",
            borderColor: "color-mix(in srgb, var(--color-vintage-burgundy) 30%, transparent)",
            color: "var(--color-vintage-burgundy)",
          }}
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
          placeholder="Спросите как сделать или напишите команду (напр. «скрой GDT000046»)…"
          className="field-input flex-1 h-12 text-sm"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Отправить"
          className="w-12 h-12 shrink-0 flex items-center justify-center transition-opacity disabled:opacity-40"
          style={{
            borderRadius: "var(--radius-app)",
            background: "var(--color-coral)",
            color: "#fff",
          }}
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
