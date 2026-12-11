import type { Metadata } from "next";
import { AdminAssistantClient } from "@/components/admin/admin-assistant-client";

export const metadata: Metadata = { title: "Админ-ассистент" };
export const dynamic = "force-dynamic";

export default function AdminAssistentPage() {
  return <AdminAssistantClient />;
}
