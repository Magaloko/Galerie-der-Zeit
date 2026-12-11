import { redirect } from "next/navigation";
import { getModuleBase } from "@/lib/module-base-server";

export const dynamic = "force-dynamic";

export default async function ProdukteReestrRedirectPage() {
  const base = await getModuleBase();
  redirect(`${base}/produkte/inventory`);
}
