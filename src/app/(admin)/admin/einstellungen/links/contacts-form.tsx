"use client";

import { useActionState } from "react";
import type { BioContacts } from "@/lib/bio-contact";
import { saveBioContactsAction } from "./actions";

const fields = [
  { id: "whatsapp", label: "Номер WhatsApp", example: "+43 678 1228875" },
  { id: "telegram-bot", label: "Каталог в Telegram", example: "https://t.me/username_bot" },
  { id: "telegram-channel", label: "Telegram-канал", example: "https://t.me/channel" },
  { id: "website", label: "Коллекция на сайте", example: "/katalog" },
  { id: "email", label: "Электронная почта", example: "mailto:name@example.com" },
] as const;

export function ContactsForm({ contacts }: { contacts: BioContacts }) {
  const [state, action, pending] = useActionState(saveBioContactsAction, null);
  return <form action={action} className="space-y-5 max-w-2xl">
    <p className="text-sm">Укажите ссылки для страницы /links. Пустое поле скрывает соответствующую кнопку.</p>
    {fields.map(field => <label className="block space-y-1" key={field.id}>
      <span className="block font-medium">{field.label}</span>
      <input name={field.id} defaultValue={field.id === "whatsapp" ? contacts[field.id].replace(/^https:\/\/wa\.me\//, "+") : contacts[field.id]} placeholder={field.example} maxLength={500}
        className="w-full min-h-11 border rounded px-3 py-2 bg-white text-black" />
      <span className="block text-xs opacity-70">Пример: {field.example}</span>
    </label>)}
    {state?.error && <p role="alert" className="text-red-700">{state.error}</p>}
    {state?.ok && <p role="status" className="text-green-700">Сохранено</p>}
    <button disabled={pending} className="min-h-11 px-5 py-2 bg-[#1B2566] text-white rounded disabled:opacity-50">{pending ? "Сохранение…" : "Сохранить"}</button>
    <a className="block underline" href="/links" target="_blank" rel="noopener noreferrer">Открыть страницу ссылок</a>
  </form>;
}
