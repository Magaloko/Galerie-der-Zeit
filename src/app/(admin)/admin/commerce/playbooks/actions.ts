"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { auditLog } from "@/lib/db/audit-log";
import { query } from "@/lib/db";

export type PlaybookActionResult = { ok: true; message?: string } | { ok: false; error: string };

type AdminUser = { id?: string | null; email?: string | null };

function revalidatePlaybooks(orderId?: string | null) {
  revalidatePath("/admin/commerce/playbooks");
  revalidatePath("/admin/commerce/events");
  revalidatePath("/admin/commerce/operations");
  revalidatePath("/admin/commerce");
  revalidatePath("/app/commerce");
  if (orderId) {
    revalidatePath(`/admin/bestellungen/${orderId}`);
    revalidatePath(`/app/bestellungen/${orderId}`);
  }
}

function log(user: AdminUser, action: string, resourceType: "order" | "payment", resourceId: string, metadata?: Record<string, unknown>) {
  void auditLog({
    actorType: "admin",
    actorId: user.id ?? undefined,
    actorEmail: user.email ?? undefined,
    action,
    resourceType,
    resourceId,
    metadata,
    severity: "warn",
  });
}

function text(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v ? v : null;
}

export async function failureWebhookRetryAction(provider: string, eventId: string, orderId: string | null, formData: FormData): Promise<PlaybookActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const note = text(formData, "note") ?? "Retry requested from failure playbook";
    const r = await query(
      `UPDATE sebo.webhook_events
       SET status = 'processing',
           retry_count = retry_count + 1,
           last_retry_requested_at = now(),
           resolution_status = 'retry_requested',
           resolution_note = $3,
           payload = payload || $4::jsonb
       WHERE provider = $1 AND event_id = $2`,
      [provider, eventId, note, JSON.stringify({ admin_retry_requested_at: new Date().toISOString() })],
    );
    if ((r.rowCount ?? 0) === 0) return { ok: false, error: "Webhook Event nicht gefunden" };
    log(session.user, "commerce.failure.webhook.retry_requested", "payment", `${provider}:${eventId}`, { order_id: orderId, note_present: !!note });
    revalidatePlaybooks(orderId);
    return { ok: true, message: "Interner Retry wurde angefordert." };
  } catch (err) {
    console.error("[failure-webhook-retry]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Retry konnte nicht angefordert werden" };
  }
}

export async function failureWebhookResolveAction(provider: string, eventId: string, orderId: string | null, formData: FormData): Promise<PlaybookActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const note = text(formData, "note") ?? "Manually resolved from failure playbook";
    const r = await query(
      `UPDATE sebo.webhook_events
       SET resolution_status = 'resolved',
           resolution_note = $3,
           resolved_at = now(),
           resolved_by = $4,
           status = CASE WHEN status = 'processing' THEN 'processed' ELSE status END
       WHERE provider = $1 AND event_id = $2`,
      [provider, eventId, note, session.user.id ?? null],
    );
    if ((r.rowCount ?? 0) === 0) return { ok: false, error: "Webhook Event nicht gefunden" };
    log(session.user, "commerce.failure.webhook.resolved", "payment", `${provider}:${eventId}`, { order_id: orderId, note_present: !!note });
    revalidatePlaybooks(orderId);
    return { ok: true, message: "Webhook Failure als resolved markiert." };
  } catch (err) {
    console.error("[failure-webhook-resolve]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Webhook konnte nicht resolved werden" };
  }
}

export async function failurePaymentResolveAction(recordId: string, orderId: string | null, formData: FormData): Promise<PlaybookActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const note = text(formData, "note") ?? "Manually resolved from failure playbook";
    const resolutionStatus = formData.get("ignore") === "on" ? "ignored" : "resolved";
    const r = await query(
      `UPDATE sebo.payment_provider_records
       SET resolution_status = $2,
           resolution_note = $3,
           resolved_at = now(),
           resolved_by = $4,
           metadata = metadata || $5::jsonb,
           aktualisiert_am = now()
       WHERE id = $1`,
      [recordId, resolutionStatus, note, session.user.id ?? null, JSON.stringify({ failure_playbook_resolution: resolutionStatus })],
    );
    if ((r.rowCount ?? 0) === 0) return { ok: false, error: "Payment Provider Record nicht gefunden" };
    log(session.user, "commerce.failure.payment.resolved", "payment", recordId, { order_id: orderId, resolution_status: resolutionStatus, note_present: !!note });
    revalidatePlaybooks(orderId);
    return { ok: true, message: resolutionStatus === "ignored" ? "Payment Failure ignoriert." : "Payment Failure als resolved markiert." };
  } catch (err) {
    console.error("[failure-payment-resolve]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Payment Failure konnte nicht resolved werden" };
  }
}
