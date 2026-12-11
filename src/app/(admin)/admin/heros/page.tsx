import type { Metadata } from "next";
import { requireModul } from "@/lib/db/operator-modules";
import { Image as ImageIcon } from "lucide-react";
import { alleHeros, getHeroVariant, getSpotlightConfig } from "@/lib/db/heros";
import { HeroManager } from "./hero-manager";

export const metadata: Metadata = { title: "Hero-Slides" };
export const dynamic = "force-dynamic";

export default async function HerosAdminPage() {
  await requireModul("heros");
  const [heros, variant, spotlight] = await Promise.all([
    alleHeros(), getHeroVariant(), getSpotlightConfig(),
  ]);

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex items-center gap-2">
        <ImageIcon className="w-5 h-5" style={{ color: 'var(--color-coral)' }} />
        <div>
          <h1 className="font-serif text-2xl" style={{ color: 'var(--color-ink)' }}>
            Hero-Slides
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--color-ink-mute)', fontFamily: 'var(--font-mono)' }}>
            {heros.filter(h => h.aktiv).length} активных · {heros.length} всего ·
            перетаскивайте для порядка слайдов
          </p>
        </div>
      </div>

      <HeroManager initialHeros={heros} initialVariant={variant} initialSpotlight={spotlight} />
    </div>
  );
}
