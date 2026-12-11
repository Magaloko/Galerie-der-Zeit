import { requireVipCustomer } from "@/lib/vip/auth";
import { listVisibleVipPreviews } from "@/lib/db/vip";
import { TelegramAuthGate } from "../auth-gate";
import { InterestButton } from "./interest-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "VIP Selection · Galerie der Zeit", robots: { index: false, follow: false } };

export default async function VipPage() {
  const customer = await requireVipCustomer();
  if (!customer) return <TelegramAuthGate><main className="p-4">
    <h1 className="text-2xl" style={{ color: "inherit" }}>VIP Selection</h1>
    <p className="mt-3">Access to this curated selection is by personal invitation. Please open the app via Telegram with your linked account.</p>
  </main></TelegramAuthGate>;
  const previews = await listVisibleVipPreviews(customer.id);
  return <TelegramAuthGate><main className="mx-auto max-w-2xl p-4 pb-10 space-y-5">
    <header className="space-y-2">
      <h1 className="text-2xl" style={{ color: "inherit" }}>VIP Selection</h1>
      <p className="text-sm opacity-70">A private preview curated for you. Pieces have not yet been acquired; availability and pricing are not guaranteed. Expressing interest does not constitute an order or reservation.</p>
    </header>
    {previews.length === 0 && <p>No previews available at the moment. Please check back later.</p>}
    {previews.map(preview => <article key={preview.id} className="overflow-hidden rounded-[14px] border border-[var(--color-line)]">
      <div className="flex overflow-x-auto snap-x snap-mandatory">
        {preview.imageIds.map((id, index) => <div key={id} className="w-full shrink-0 snap-center">
          {/* Private bytes must bypass the public Next image optimizer/cache. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/telegram/vip/images/${id}`} alt={`${preview.title} · ${index + 1}`}
            loading="lazy" className="aspect-[4/3] w-full object-contain" />
        </div>)}
      </div>
      <div className="space-y-3 p-4">
        <h2 className="text-xl break-words" style={{ color: "inherit" }}>{preview.title}</h2>
        <p className="whitespace-pre-wrap break-words text-sm">{preview.description}</p>
        {preview.vipPriceAmount !== null && preview.vipPriceCurrency && <p className="text-sm">
          Estimated price: {new Intl.NumberFormat("en-US", { style: "currency", currency: preview.vipPriceCurrency }).format(Number(preview.vipPriceAmount))}
        </p>}
        <InterestButton key={`${preview.id}:${preview.interested}`} previewId={preview.id} interested={preview.interested} />
      </div>
    </article>)}
  </main></TelegramAuthGate>;
}
