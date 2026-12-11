import { PreisanalyseContent } from "@/app/(admin)/admin/preisanalyse/page";

export { metadata } from "@/app/(admin)/admin/preisanalyse/page";
export const dynamic = "force-dynamic";

export default function AppPreisanalysePage() {
  return <PreisanalyseContent variant="app" />;
}
