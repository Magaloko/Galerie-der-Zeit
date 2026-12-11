"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { subscriberDeleteAction } from "../actions";
import type { NewsletterSubscriber } from "@/types/newsletter";

export function SubscriberRow({ subscriber }: { subscriber: NewsletterSubscriber }) {
  const [pending, startTransition] = useTransition();

  return (
    <tr className={`hover:bg-vintage-parchment/30 transition-colors ${pending ? "opacity-50" : ""}`}>
      <td className="px-4 py-3 text-vintage-ink">{subscriber.email}</td>
      <td className="px-4 py-3 text-vintage-dust">{subscriber.vorname ?? "–"}</td>
      <td className="px-4 py-3 text-vintage-dust text-xs">{subscriber.quelle ?? "–"}</td>
      <td className="px-4 py-3 text-center">
        <SubscriberStatus subscriber={subscriber} />
      </td>
      <td className="px-4 py-3 text-vintage-dust text-xs">{new Date(subscriber.erstellt_am).toLocaleDateString("ru-RU")}</td>
      <td className="px-4 py-3 text-right">
        <button onClick={() => { if (confirm("Удалить безвозвратно?")) startTransition(() => subscriberDeleteAction(subscriber.id)); }}
          disabled={pending}
          className="p-1.5 text-vintage-dust hover:text-vintage-burgundy"
          aria-label={`Удалить ${subscriber.email}`}>
          <Trash2 className="w-4 h-4" />
        </button>
      </td>
    </tr>
  );
}

export function SubscriberCard({ subscriber }: { subscriber: NewsletterSubscriber }) {
  const [pending, startTransition] = useTransition();

  return (
    <article className={`bg-vintage-white border border-vintage-sand p-4 ${pending ? "opacity-50" : ""}`} style={{ borderRadius: "var(--radius-card)" }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-all text-sm font-medium text-vintage-ink">{subscriber.email}</p>
          <p className="mt-1 text-xs text-vintage-dust">{subscriber.vorname ?? "Имя не указано"}</p>
        </div>
        <SubscriberStatus subscriber={subscriber} />
      </div>
      <div className="mt-4 flex items-end justify-between gap-3 border-t border-vintage-sand/50 pt-3">
        <dl className="grid grid-cols-2 gap-x-6 text-xs text-vintage-dust">
          <div><dt>Источник</dt><dd className="mt-1 text-vintage-ink">{subscriber.quelle ?? "–"}</dd></div>
          <div><dt>С даты</dt><dd className="mt-1 text-vintage-ink">{new Date(subscriber.erstellt_am).toLocaleDateString("ru-RU")}</dd></div>
        </dl>
        <button
          onClick={() => { if (confirm("Удалить безвозвратно?")) startTransition(() => subscriberDeleteAction(subscriber.id)); }}
          disabled={pending}
          className="row-action shrink-0 text-vintage-dust hover:text-vintage-burgundy"
          aria-label={`Удалить ${subscriber.email}`}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
}

function SubscriberStatus({ subscriber }: { subscriber: NewsletterSubscriber }) {
  const aktiv = subscriber.confirmed_am && !subscriber.unsubscribed_am;
  if (aktiv) return <span className="shrink-0 px-2 py-1 text-xs bg-vintage-sage/10 text-vintage-sage" style={{ borderRadius: "var(--radius-vintage)" }}>активен</span>;
  if (subscriber.unsubscribed_am) return <span className="shrink-0 px-2 py-1 text-xs bg-vintage-burgundy/10 text-vintage-burgundy" style={{ borderRadius: "var(--radius-vintage)" }}>отписан</span>;
  return <span className="shrink-0 px-2 py-1 text-xs bg-vintage-gold/10 text-vintage-gold" style={{ borderRadius: "var(--radius-vintage)" }}>не подтверждён</span>;
}
