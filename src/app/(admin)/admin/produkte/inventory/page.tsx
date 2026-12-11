import type { Metadata } from "next";
import { auth } from "@/lib/auth/config";
import { getOperatorPreferences } from "@/lib/db/operator-preferences";
import { getModuleBase } from "@/lib/module-base-server";
import { reestrProdukteLaden } from "@/lib/db/reestr";
import { alleWechselkurse } from "@/lib/db/wechselkurse";
import { alleKategorienAdmin } from "@/lib/db/kategorien";
import { inventoryLevels, inventorySummary, stockLocations } from "@/lib/db/inventory";
import { ReestrClient } from "../reestr/reestr-client";

export const metadata: Metadata = { title: "Inventory & Finance" };
export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const base = await getModuleBase();
  const session = await auth();
  const [produkte, kurse, kategorien, invSummary, locations, levels, prefs] = await Promise.all([
    reestrProdukteLaden(1000),
    alleWechselkurse(),
    alleKategorienAdmin().catch(() => []),
    inventorySummary().catch(() => null),
    stockLocations().catch(() => []),
    inventoryLevels(200).catch(() => []),
    session?.user?.id ? getOperatorPreferences(session.user.id) : Promise.resolve(null),
  ]);

  const eurKurs = kurse.find((k) => k.waehrung === "EUR")?.rate_to_kzt ?? 502.74;

  return (
    <ReestrClient
      initialProdukte={produkte}
      kategorien={kategorien.map((k) => ({ id: k.id, name: k.name }))}
      kurse={kurse}
      initialEurToKzt={eurKurs}
      base={base}
      defaultScope="alle"
      initialPageSize={prefs?.reestr_page_size}
      initialHiddenCols={prefs?.reestr_hidden_cols}
      inventoryMeta={{
        summary: invSummary,
        locations,
        levels,
      }}
    />
  );
}
