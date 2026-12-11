import { query } from "@/lib/db";
import crypto from "crypto";

/* ──────────────────────────────────────────────────────────────────────────
 * Audit-Log
 *
 * Append-only Trail für sicherheitsrelevante Änderungen.
 * Migration 041/078: Tabelle sebo.audit_log existiert bereits. Wir behalten
 * das alte Interface (action, actorEmail, entity, altWert, neuWert) bei und
 * ergänzen ein erweitertes Interface (actorType, resourceType, resourceId,
 * metadata, severity) für neue Datenschutz-Logs.
 * ────────────────────────────────────────────────────────────────────────── */

export type AuditActorType = "admin" | "customer" | "system" | "webhook";
export type AuditResourceType = "customer" | "order" | "payment" | "settings" | "product" | "affiliate";
export type AuditSeverity = "info" | "warn" | "critical";

/** Legacy-Interface für existierende Aufrufe (Feature-Flags, Module, etc.). */
export interface AuditEntry {
  action:      string;
  actorEmail?: string | null;
  entity?:     string | null;
  altWert?:    unknown;
  neuWert?:    unknown;
}

/** Erweitertes Interface für Datenschutz-/Sicherheits-Audit (neu). */
export interface AuditEntryV2 {
  actorType: AuditActorType;
  actorId?: string;
  actorEmail?: string;
  action: string;
  resourceType: AuditResourceType;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  severity?: AuditSeverity;
  ipHash?: string;
  userAgentHash?: string;
}

function hash(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return crypto.createHash("sha256").update(value).digest("hex");
}

function inferResourceType(action: string): AuditResourceType {
  if (action.startsWith("customer.")) return "customer";
  if (action.startsWith("order.")) return "order";
  if (action.startsWith("payment.")) return "payment";
  if (action.startsWith("produkt") || action.startsWith("product")) return "product";
  if (action.startsWith("affiliate")) return "affiliate";
  return "settings";
}

/** Schreibt einen Audit-Log-Eintrag. Schluckt Fehler (best-effort). */
export async function auditLog(entry: AuditEntry | AuditEntryV2): Promise<void> {
  try {
    // Unterscheide Legacy vs. V2
    const isV2 = "actorType" in entry;

    const actorType = isV2 ? entry.actorType : "admin";
    const actorId   = isV2 ? entry.actorId : undefined;
    const actorEmail = isV2 ? entry.actorEmail : entry.actorEmail;
    const action    = entry.action;
    const resourceType = isV2 ? entry.resourceType : inferResourceType(entry.action);
    const resourceId   = isV2 ? entry.resourceId : entry.entity ?? undefined;
    const severity  = isV2 ? entry.severity : undefined;
    const ipHash      = isV2 ? entry.ipHash : undefined;
    const userAgentHash = isV2 ? entry.userAgentHash : undefined;

    const metadata: Record<string, unknown> = isV2
      ? (entry.metadata ?? {})
      : {};

    // Legacy-Felder altWert/neuWert in metadata übernehmen
    if (!isV2) {
      if (entry.altWert !== undefined) metadata.alt_wert = entry.altWert;
      if (entry.neuWert !== undefined) metadata.neu_wert = entry.neuWert;
    }

    await query(
      `INSERT INTO sebo.audit_log
         (actor_type, actor_id, actor_email, action, resource_type, resource_id,
          metadata, severity, ip_hash, user_agent_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        actorType,
        actorId ?? null,
        actorEmail ?? null,
        action,
        resourceType,
        resourceId ?? null,
        JSON.stringify(metadata),
        severity ?? "info",
        hash(ipHash),
        hash(userAgentHash),
      ]
    );
  } catch (err) {
    // Niemals den Aufrufer brechen — Audit ist best-effort.
    console.warn("[audit-log] Schreiben fehlgeschlagen:", err);
  }
}

/** Alias für neue Datenschutz-/Sicherheits-Logs. */
export const auditLogV2 = auditLog;
