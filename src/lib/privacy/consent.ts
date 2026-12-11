import "server-only";

import { createHash, createHmac } from "crypto";
import { query } from "@/lib/db";
import {
  CONSENT_TEXTS_RU,
  KZ_CONSENT_VALIDITY_DAYS,
  KZ_PRIVACY_POLICY_VERSION,
  type PrivacyPurpose,
} from "./policy";

interface RecordConsentInput {
  decisionId: string;
  subjectType: string;
  subjectId?: string | null;
  subjectName?: string | null;
  subjectEmail?: string | null;
  evidenceId?: string | null;
  purpose: PrivacyPurpose;
  dataCategories: string[];
  thirdParties?: string[];
  transferDestinations?: string[];
  source: string;
  headers?: Headers;
  metadata?: Record<string, unknown>;
}

function evidenceSecret(): string {
  const secret =
    process.env.PRIVACY_EVIDENCE_SECRET ??
    process.env.AUTH_SECRET ??
    process.env.NEXTAUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("PRIVACY_EVIDENCE_SECRET oder AUTH_SECRET fehlt");
  }
  return secret ?? "gdt-development-only";
}

function hmac(value: string | null | undefined): string | null {
  if (!value) return null;
  return createHmac("sha256", evidenceSecret()).update(value).digest("hex");
}

function requestIp(headers?: Headers): string | null {
  if (!headers) return null;
  return headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

export function activeEmailProcessor(): string {
  return (process.env.EMAIL_PROVIDER ?? "brevo").toLowerCase() === "resend"
    ? "Resend, Inc."
    : "Brevo SAS";
}

export function activeDataProcessors(): string[] {
  const processors: string[] = [];
  if (process.env.DATABASE_URL?.includes("supabase")) processors.push("Supabase, Inc.");
  if (process.env.REDIS_URL?.includes("upstash")) processors.push("Upstash, Inc.");
  return processors;
}

export async function recordConsent(input: RecordConsentInput): Promise<void> {
  const policyVersion = KZ_PRIVACY_POLICY_VERSION;
  const consentText = CONSENT_TEXTS_RU[input.purpose];
  const consentTextHash = createHash("sha256").update(consentText).digest("hex");
  const identity = input.subjectId ?? input.subjectEmail?.toLowerCase() ?? input.evidenceId ?? "anonymous";
  const dedupeKey = createHmac("sha256", evidenceSecret())
    .update(`${input.purpose}|${policyVersion}|${input.subjectType}|${identity}`)
    .digest("hex");
  const destinations = input.transferDestinations ?? [];
  const expiresAt = new Date(Date.now() + KZ_CONSENT_VALIDITY_DAYS * 24 * 60 * 60 * 1000);

  await query(
    `INSERT INTO sebo.privacy_consents
       (decision_id, dedupe_key, subject_type, subject_id, subject_name, subject_email,
        evidence_id, purpose, policy_version, consent_text_hash, data_categories,
        third_parties, cross_border, transfer_destinations, source, granted,
        expires_at, ip_hash, user_agent_hash, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,true,$16,$17,$18,$19::jsonb)
     ON CONFLICT (decision_id) DO NOTHING`,
    [
      input.decisionId,
      dedupeKey,
      input.subjectType,
      input.subjectId ?? null,
      input.subjectName ?? null,
      input.subjectEmail?.toLowerCase() ?? null,
      input.evidenceId ?? null,
      input.purpose,
      policyVersion,
      consentTextHash,
      input.dataCategories,
      input.thirdParties ?? [],
      destinations.length > 0,
      destinations,
      input.source,
      expiresAt,
      hmac(requestIp(input.headers)),
      hmac(input.headers?.get("user-agent")),
      JSON.stringify(input.metadata ?? {}),
    ],
  );
}
