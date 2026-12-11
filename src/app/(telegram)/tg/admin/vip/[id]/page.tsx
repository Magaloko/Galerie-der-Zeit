import Link from "next/link";
import { notFound } from "next/navigation";
import { requireVipAdmin } from "@/lib/vip/auth";
import { getAdminVipPreview } from "@/lib/db/vip";
import { TelegramAuthGate } from "../../../auth-gate";
import { AdminBack, AdminNotAllowed } from "../../_ui";
import { VipEditor } from "../editor-client";
import { vipWorklist, linkedVipProduct } from "@/lib/db/vip-operations";
import { VipTaskForm, VipProductTransition, VipImageRelease } from "../workflow-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Редактор VIP · Mini-App", robots: { index: false, follow: false } };

export default async function VipAdminDetail({ params }: { params: Promise<{ id: string }> }) {
  if (!await requireVipAdmin()) return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  let preview;
  try { preview = await getAdminVipPreview(id); }
  catch { return <TelegramAuthGate><main className="p-4"><p>Не удалось загрузить карточку. Обновите страницу.</p></main></TelegramAuthGate>; }
  if (!preview) notFound();
  const [tasks, productId] = await Promise.all([vipWorklist(id), linkedVipProduct(id)]);
  return <TelegramAuthGate><main className="mx-auto max-w-2xl p-4 pb-10 space-y-6">
    <AdminBack href="/tg/admin/vip" label="VIP-предложения" />
    <h1 style={{ color: "inherit" }} className="text-2xl">Редактор VIP-карточки</h1>
    {!productId && <VipEditor key={preview.id} preview={preview} />}
    {productId && <div className="tg-editor-card p-4 space-y-3">
      <p>Предложение переведено в товар. Дальнейшие изменения — в карточке товара. История интереса сохранена.</p>
      <div className="flex gap-3 overflow-x-auto">{preview.imageIds.map(imageId =>
        // eslint-disable-next-line @next/next/no-img-element
        <img key={imageId} src={`/api/telegram/vip/images/${imageId}`} alt={preview.title} className="h-28 w-28 shrink-0 rounded-xl object-contain" />
      )}</div>
      <VipImageRelease id={id} imageIds={preview.imageIds} />
    </div>}
    {productId ? <Link href={`/tg/admin/produkte/${productId}`} className="tg-editor-chip flex min-h-12 items-center px-4">Открыть связанный товар →</Link> : <VipProductTransition previewId={id} />}
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Работа с запросами</h2>
      {tasks.length === 0 && <p className="text-sm">Новые отметки интереса появятся здесь как задачи.</p>}
      {tasks.map(task => <article key={`${task.id}:${task.status}:${task.zugewiesen_an}:${task.beschreibung}`} className="tg-editor-card p-4 space-y-3">
        <Link className="font-semibold underline" href={`/tg/admin/kunden/${task.customer_id}`}>{task.customer_name}</Link>
        <VipTaskForm id={task.id} status={task.status} note={task.beschreibung} owner={task.owner_name} />
      </article>)}
    </section>
  </main></TelegramAuthGate>;
}
