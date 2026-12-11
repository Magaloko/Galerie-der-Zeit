"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { auditLog } from "@/lib/db/audit-log";
import {
  supportCaseAssign,
  supportCaseCreateFromSource,
  supportCaseMessageCreate,
  supportCaseMessageDispatch,
  supportCaseNoteAdd,
  supportCaseRecordResolution,
  supportCaseSuggestionApply,
  supportCaseSuggestionDismiss,
  supportCaseUpdate,
  type SupportCaseMessageChannel,
  type SupportCasePriority,
  type SupportCaseStatus,
} from "@/lib/db/customer-service-cases";

export type CaseActionResult = { ok: true; message?: string } | { ok: false; error: string };

const STATUS: SupportCaseStatus[] = ["open", "pending", "waiting_customer", "resolved", "closed", "cancelled"];
const PRIORITY: SupportCasePriority[] = ["low", "normal", "high", "urgent"];
const CHANNELS: SupportCaseMessageChannel[] = ["email", "telegram", "whatsapp", "phone", "internal"];

type AdminUser = { id?: string | null; email?: string | null };

function revalidateCases(orderId?: string | null, caseId?: string | null) {
  revalidatePath("/admin/commerce/cases");
  revalidatePath("/admin/commerce/cases/workload");
  revalidatePath("/admin/commerce/cases/suggestions");
  revalidatePath("/admin/commerce/cases/resolutions");
  if (caseId) revalidatePath(`/admin/commerce/cases/${caseId}`);
  revalidatePath("/admin/commerce/operations");
  revalidatePath("/admin/commerce/playbooks");
  revalidatePath("/admin/commerce");
  revalidatePath("/app/commerce");
  if (orderId) {
    revalidatePath(`/admin/bestellungen/${orderId}`);
    revalidatePath(`/app/bestellungen/${orderId}`);
  }
}

function log(user: AdminUser, action: string, caseId: string, metadata?: Record<string, unknown>) {
  void auditLog({
    actorType: "admin",
    actorId: user.id ?? undefined,
    actorEmail: user.email ?? undefined,
    action,
    resourceType: "order",
    resourceId: caseId,
    metadata,
    severity: "info",
  });
}

function text(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v ? v : null;
}

export async function caseCreateFromSourceAction(sourceType: string, sourceId: string): Promise<CaseActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const caseId = await supportCaseCreateFromSource({ sourceType, sourceId, actorId: session.user.id ?? null });
    log(session.user, "support.case.create_from_source", caseId, { source_type: sourceType, source_id: sourceId });
    revalidateCases();
    return { ok: true, message: "Support Case erstellt." };
  } catch (err) {
    console.error("[support-case-create]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Support Case konnte nicht erstellt werden" };
  }
}

export async function caseUpdateAction(caseId: string, formData: FormData): Promise<CaseActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const status = text(formData, "status") as SupportCaseStatus | null;
  const priority = text(formData, "priority") as SupportCasePriority | null;
  if (status && !STATUS.includes(status)) return { ok: false, error: "Ungültiger Case-Status" };
  if (priority && !PRIORITY.includes(priority)) return { ok: false, error: "Ungültige Case-Priority" };
  try {
    const result = await supportCaseUpdate({ caseId, status: status ?? undefined, priority: priority ?? undefined });
    log(session.user, "support.case.update", caseId, { status, priority });
    revalidateCases(result.orderId, caseId);
    return { ok: true, message: "Case aktualisiert." };
  } catch (err) {
    console.error("[support-case-update]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Support Case konnte nicht aktualisiert werden" };
  }
}

export async function caseNoteAddAction(caseId: string, formData: FormData): Promise<CaseActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const body = text(formData, "body");
  if (!body) return { ok: false, error: "Notiz fehlt" };
  try {
    const result = await supportCaseNoteAdd({ caseId, body, noteType: "internal", actorId: session.user.id ?? null });
    log(session.user, "support.case.note_add", caseId, { body_length: body.length });
    revalidateCases(result.orderId, caseId);
    return { ok: true, message: "Case-Notiz gespeichert." };
  } catch (err) {
    console.error("[support-case-note]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Case-Notiz konnte nicht gespeichert werden" };
  }
}

export async function caseMessageCreateAction(caseId: string, formData: FormData): Promise<CaseActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const channel = text(formData, "channel") as SupportCaseMessageChannel | null;
  const subject = text(formData, "subject");
  const body = text(formData, "body");
  if (!channel || !CHANNELS.includes(channel)) return { ok: false, error: "Ungültiger Kommunikationskanal" };
  if (!body) return { ok: false, error: "Nachrichtentext fehlt" };
  try {
    const result = await supportCaseMessageCreate({ caseId, channel, subject, body, actorId: session.user.id ?? null });
    log(session.user, "support.case.message_draft_create", caseId, { channel, message_id: result.id, body_length: body.length });
    revalidateCases(result.orderId, caseId);
    return { ok: true, message: "Nachrichten-Draft erstellt." };
  } catch (err) {
    console.error("[support-case-message-create]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Nachrichten-Draft konnte nicht erstellt werden" };
  }
}

export async function caseMessageDispatchAction(messageId: string): Promise<CaseActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const result = await supportCaseMessageDispatch({ messageId, actorId: session.user.id ?? null });
    log(session.user, "support.case.message_dispatch", result.caseId, { message_id: messageId, status: result.status });
    revalidateCases(result.orderId, result.caseId);
    return { ok: true, message: result.message };
  } catch (err) {
    console.error("[support-case-message-dispatch]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Nachricht konnte nicht freigegeben werden" };
  }
}

export async function caseAssignAction(caseId: string, formData: FormData): Promise<CaseActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const assignedTo = text(formData, "assigned_to");
  try {
    const result = await supportCaseAssign({ caseId, assignedTo: assignedTo === "unassigned" ? null : assignedTo, actorId: session.user.id ?? null });
    log(session.user, "support.case.assign", caseId, { assigned_to: assignedTo ?? null });
    revalidateCases(result.orderId, caseId);
    return { ok: true, message: "Case-Zuordnung aktualisiert." };
  } catch (err) {
    console.error("[support-case-assign]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Case-Zuordnung konnte nicht aktualisiert werden" };
  }
}

export async function caseSuggestionApplyAction(caseId: string, ruleKey: string): Promise<CaseActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const result = await supportCaseSuggestionApply({ caseId, ruleKey, actorId: session.user.id ?? null });
    log(session.user, "support.case.suggestion_apply", caseId, { rule_key: ruleKey, action_type: result.actionType });
    revalidateCases(result.orderId, caseId);
    return { ok: true, message: "Vorschlag angewendet." };
  } catch (err) {
    console.error("[support-case-suggestion-apply]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Vorschlag konnte nicht angewendet werden" };
  }
}

export async function caseSuggestionDismissAction(caseId: string, ruleKey: string): Promise<CaseActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const result = await supportCaseSuggestionDismiss({ caseId, ruleKey, actorId: session.user.id ?? null });
    log(session.user, "support.case.suggestion_dismiss", caseId, { rule_key: ruleKey });
    revalidateCases(result.orderId, caseId);
    return { ok: true, message: "Vorschlag ausgeblendet." };
  } catch (err) {
    console.error("[support-case-suggestion-dismiss]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Vorschlag konnte nicht ausgeblendet werden" };
  }
}

export async function caseResolutionSaveAction(caseId: string, formData: FormData): Promise<CaseActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const resolutionCodeId = text(formData, "resolution_code_id");
  const rootCause = text(formData, "root_cause");
  const resolutionSummary = text(formData, "resolution_summary");
  const markResolved = formData.get("mark_resolved") === "on";
  if (!resolutionCodeId && !rootCause && !resolutionSummary) return { ok: false, error: "Resolution fehlt" };
  try {
    const result = await supportCaseRecordResolution({
      caseId,
      resolutionCodeId: resolutionCodeId === "none" ? null : resolutionCodeId,
      rootCause,
      resolutionSummary,
      markResolved,
      actorId: session.user.id ?? null,
    });
    log(session.user, "support.case.resolution_save", caseId, { resolution_code_id: resolutionCodeId, mark_resolved: markResolved });
    revalidateCases(result.orderId, caseId);
    return { ok: true, message: "Resolution gespeichert." };
  } catch (err) {
    console.error("[support-case-resolution-save]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Resolution konnte nicht gespeichert werden" };
  }
}
