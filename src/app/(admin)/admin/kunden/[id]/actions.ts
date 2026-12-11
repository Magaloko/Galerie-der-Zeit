"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth/config";
import { auditLog } from "@/lib/db/audit-log";
import {
  tagZuweisen, tagEntfernen, tagErstellen,
  noteErstellen, notePinnen, noteLoeschen,
  taskErstellen, taskStatusAendern, taskLoeschen,
  stageAktualisieren, dncSetzen,
} from "@/lib/db/crm";
import type { TaskStatus, TaskPrioritaet } from "@/types/crm";

async function adminCheck() {
  const session = await auth();
  if (!session || (session.user.role !== "admin" && session.user.role !== "superadmin")) {
    throw new Error("Нет прав");
  }
  return session.user;
}

function logCustomerAction(
  user: { id?: string | null; email?: string | null },
  action: string,
  customerId: string,
  metadata?: Record<string, unknown>,
  severity: import("@/lib/db/audit-log").AuditSeverity = "info"
) {
  void auditLog({
    actorType: "admin",
    actorId: user.id ?? undefined,
    actorEmail: user.email ?? undefined,
    action,
    resourceType: "customer",
    resourceId: customerId,
    metadata,
    severity,
  });
}

// ─── TAGS ────────────────────────────────────────────────────────────────
export async function tagAssignAction(customerId: string, tagId: number): Promise<void> {
  const admin = await adminCheck();
  await tagZuweisen(customerId, tagId, admin.id ?? undefined);
  logCustomerAction(admin, "customer.tag.assign", customerId, { tag_id: tagId });
  revalidatePath(`/admin/kunden/${customerId}`);
}

export async function tagRemoveAction(customerId: string, tagId: number): Promise<void> {
  const admin = await adminCheck();
  await tagEntfernen(customerId, tagId);
  logCustomerAction(admin, "customer.tag.remove", customerId, { tag_id: tagId });
  revalidatePath(`/admin/kunden/${customerId}`);
}

export async function tagCreateAction(name: string, farbe: string): Promise<{ ok?: boolean; fehler?: string }> {
  const admin = await adminCheck();
  if (!name.trim()) return { fehler: "Укажите название" };
  try {
    const tag = await tagErstellen({ name, farbe });
    void auditLog({
      actorType: "admin",
      actorId: admin.id ?? undefined,
      actorEmail: admin.email ?? undefined,
      action: "customer.tag.create",
      resourceType: "customer",
      resourceId: String(tag.id),
      metadata: { tag_name: name },
    });
    revalidatePath(`/admin/kunden`, "layout");
    return { ok: true };
  } catch {
    return { fehler: "Тег уже существует или произошла ошибка" };
  }
}

// ─── NOTES ───────────────────────────────────────────────────────────────
export async function noteCreateAction(customerId: string, inhalt: string): Promise<void> {
  const admin = await adminCheck();
  if (!inhalt.trim()) return;
  await noteErstellen({ customer_id: customerId, inhalt, erstellt_von: admin.id ?? undefined });
  logCustomerAction(admin, "customer.note.create", customerId, { note_length: inhalt.length });
  revalidatePath(`/admin/kunden/${customerId}`);
}

export async function notePinAction(noteId: string, customerId: string, pinned: boolean): Promise<void> {
  const admin = await adminCheck();
  await notePinnen(noteId, pinned);
  logCustomerAction(admin, "customer.note.pin", customerId, { note_id: noteId, pinned });
  revalidatePath(`/admin/kunden/${customerId}`);
}

export async function noteDeleteAction(noteId: string, customerId: string): Promise<void> {
  const admin = await adminCheck();
  await noteLoeschen(noteId);
  logCustomerAction(admin, "customer.note.delete", customerId, { note_id: noteId }, "warn");
  revalidatePath(`/admin/kunden/${customerId}`);
}

// ─── TASKS ───────────────────────────────────────────────────────────────
export async function taskCreateAction(data: {
  customer_id?: string;
  titel:        string;
  beschreibung?: string;
  prioritaet?:  TaskPrioritaet;
  faellig_am?:  string;
}): Promise<{ ok?: boolean; fehler?: string }> {
  const admin = await adminCheck();
  if (!data.titel.trim()) return { fehler: "Укажите название задачи" };
  await taskErstellen({
    titel:         data.titel,
    beschreibung:  data.beschreibung,
    customer_id:   data.customer_id,
    erstellt_von:  admin.id ?? undefined,
    zugewiesen_an: admin.id ?? undefined,
    prioritaet:    data.prioritaet,
    faellig_am:    data.faellig_am,
  });
  if (data.customer_id) {
    logCustomerAction(admin, "customer.task.create", data.customer_id, { task_title: data.titel });
    revalidatePath(`/admin/kunden/${data.customer_id}`);
  }
  revalidatePath(`/admin/crm/tasks`);
  return { ok: true };
}

export async function taskStatusAction(taskId: string, status: TaskStatus, customerId?: string): Promise<void> {
  const admin = await adminCheck();
  await taskStatusAendern(taskId, status);
  if (customerId) {
    logCustomerAction(admin, "customer.task.status", customerId, { task_id: taskId, status });
    revalidatePath(`/admin/kunden/${customerId}`);
  }
  revalidatePath(`/admin/crm/tasks`);
}

export async function taskDeleteAction(taskId: string, customerId?: string): Promise<void> {
  const admin = await adminCheck();
  await taskLoeschen(taskId);
  if (customerId) {
    logCustomerAction(admin, "customer.task.delete", customerId, { task_id: taskId }, "warn");
    revalidatePath(`/admin/kunden/${customerId}`);
  }
  revalidatePath(`/admin/crm/tasks`);
}

// ─── STAGE ───────────────────────────────────────────────────────────────
export async function stageSetAction(customerId: string, stageId: number): Promise<void> {
  const admin = await adminCheck();
  await stageAktualisieren(customerId, stageId);
  logCustomerAction(admin, "customer.stage.set", customerId, { stage_id: stageId });
  revalidatePath(`/admin/kunden/${customerId}`);
}

// ─── DNC ─────────────────────────────────────────────────────────────────
export async function dncAction(customerId: string, grund?: string): Promise<void> {
  const admin = await adminCheck();
  await dncSetzen(customerId, grund);
  logCustomerAction(admin, "customer.dnc.set", customerId, { reason_present: !!grund }, "warn");
  revalidatePath(`/admin/kunden/${customerId}`);
}
