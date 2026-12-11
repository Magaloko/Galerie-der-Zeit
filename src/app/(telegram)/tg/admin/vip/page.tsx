import Link from "next/link";
import { requireVipAdmin } from "@/lib/vip/auth";
import { listAdminVipPreviews } from "@/lib/db/vip";
import { TelegramAuthGate } from "../../auth-gate";
import { AdminBack, AdminNotAllowed } from "../_ui";
import { VipCreateForm } from "./editor-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "VIP-предложения · Mini-App", robots: { index: false, follow: false } };
const labels = { draft: "Черновик", visible: "Виден VIP", withdrawn: "Снят с показа" };

export default async function VipAdminPage() {
  if (!await requireVipAdmin()) return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  let previews;
  try { previews = await listAdminVipPreviews(); }
  catch { return <TelegramAuthGate><main className="p-4"><p>Не удалось загрузить карточки. Обновите страницу.</p></main></TelegramAuthGate>; }
  return <TelegramAuthGate><main className="mx-auto max-w-2xl p-4 pb-10 space-y-6">
    <AdminBack href="/tg/admin" label="Админ-панель" />
    <h1 style={{ color: "inherit" }} className="text-2xl">VIP-предложения</h1>
    <VipCreateForm />
    <section className="space-y-3">
      <h2 style={{ color: "inherit" }} className="text-lg">Последние карточки</h2>
      {previews.length === 0 && <p className="opacity-70">Пока нет карточек. Начните со ссылки на предложение.</p>}
      {previews.map(preview => <Link key={preview.id} href={`/tg/admin/vip/${preview.id}`}
        className="block rounded-[14px] border border-[var(--tg-app-border)] p-4 space-y-1">
        <p className="break-words">{preview.title || "Без названия"}</p>
        <p className="text-sm opacity-70">{labels[preview.status]}</p>
        <p className="text-sm" style={{ color: "var(--tg-app-label)" }}>Интерес: {preview.interest_count} · В работе: {preview.open_tasks}</p>
      </Link>)}
    </section>
  </main></TelegramAuthGate>;
}
