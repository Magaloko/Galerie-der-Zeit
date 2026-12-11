import Link from "next/link";
import { requireVipAdmin } from "@/lib/vip/auth";
import { TelegramAuthGate } from "../../../auth-gate";
import { AdminBack, AdminNotAllowed } from "../../_ui";
import { ProduktNeuButton } from "../produkt-neu-button";

export const dynamic = "force-dynamic";
export default async function NewProductPage() {
  const admin = await requireVipAdmin();
  if (!admin) return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  return <TelegramAuthGate><main className="mx-auto max-w-xl space-y-4 p-4">
    <AdminBack href="/tg/admin/produkte" label="Товары" />
    <h1 className="text-xl font-semibold" style={{ color: "var(--tg-app-text)" }}>Добавить товар</h1>
    <section className="tg-editor-card space-y-3 p-4">
      <h2 className="font-semibold">Начните с фотографий</h2>
      <p>Отправьте фотографии одного товара в личный чат с ботом одним альбомом. В подписи укажите название, цену и валюту: KZT, EUR, USD или RUB.</p>
      <pre className="whitespace-pre-wrap">{"Ваза\n120 EUR"}</pre>
      <p>Бот всегда создаёт черновик. Дождитесь подтверждения количества фото и нажмите «🔎 Проверить черновик». Проверьте фотографии, цену и категорию, затем подтвердите публикацию.</p>
    </section>
    <p>Или создайте пустой черновик и добавьте фотографии в редакторе:</p>
    <ProduktNeuButton />
    <Link href="/tg/admin/produkte?status=entwurf" className="inline-flex min-h-11 items-center underline">Продолжить черновик</Link>
  </main></TelegramAuthGate>;
}
