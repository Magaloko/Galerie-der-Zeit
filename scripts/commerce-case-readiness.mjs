#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const projectRoot = new URL("..", import.meta.url).pathname.replace(/\/scripts\/$/, "");

const base = projectRoot || process.cwd();
let failures = 0;

function rel(path) {
  return join(base, path);
}

function ok(message) {
  console.log(`✓ ${message}`);
}

function fail(message) {
  failures += 1;
  console.error(`✗ ${message}`);
}

function requireFile(path) {
  if (existsSync(rel(path))) ok(path);
  else fail(`Fehlt: ${path}`);
}

function requireContains(path, needle, label = needle) {
  const full = rel(path);
  if (!existsSync(full)) return fail(`Fehlt: ${path}`);
  const content = readFileSync(full, "utf8");
  if (content.includes(needle)) ok(`${path} enthält ${label}`);
  else fail(`${path} enthält nicht ${label}`);
}

console.log("✦ Commerce Case Readiness Check\n");

const migrations = [
  "087_medusa_telegram_checkout_sessions.sql",
  "088_medusa_fulfillment_returns.sql",
  "089_medusa_refund_restock_lifecycle.sql",
  "090_medusa_exchange_claims_ux.sql",
  "091_medusa_promotion_adjustments.sql",
  "092_medusa_payment_provider_records.sql",
  "093_medusa_shipping_delivery_profiles.sql",
  "094_medusa_tax_regions_lines.sql",
  "095_medusa_commerce_foundation_settings.sql",
  "096_medusa_commerce_event_observability.sql",
  "097_medusa_order_operations_cockpit.sql",
  "098_medusa_provider_failure_playbooks.sql",
  "099_medusa_customer_service_case_layer.sql",
  "100_medusa_case_detail_communication_timeline.sql",
  "101_medusa_case_communication_channels.sql",
  "102_medusa_case_sla_workload_dashboard.sql",
  "103_medusa_case_automation_safe_suggestions.sql",
  "104_medusa_case_knowledge_resolution_library.sql",
  "105_medusa_case_reporting_insights.sql",
  "106_fix_variant_price_list_updated_at.sql",
];

console.log("Migrationen");
for (const file of migrations) requireFile(`sql/${file}`);

console.log("\nSQL Artefakte");
requireContains("sql/099_medusa_customer_service_case_layer.sql", "customer_service_case_inbox");
requireContains("sql/100_medusa_case_detail_communication_timeline.sql", "support_case_reply_templates");
requireContains("sql/101_medusa_case_communication_channels.sql", "support_case_messages");
requireContains("sql/102_medusa_case_sla_workload_dashboard.sql", "support_case_sla_dashboard");
requireContains("sql/103_medusa_case_automation_safe_suggestions.sql", "support_case_safe_suggestions");
requireContains("sql/104_medusa_case_knowledge_resolution_library.sql", "support_case_resolution_library_stats");
requireContains("sql/105_medusa_case_reporting_insights.sql", "support_case_insights_summary");
requireContains("sql/105_medusa_case_reporting_insights.sql", "support_case_agent_insights");

console.log("\nAdmin Routen");
const routes = [
  "src/app/(admin)/admin/commerce/page.tsx",
  "src/app/(admin)/admin/commerce/events/page.tsx",
  "src/app/(admin)/admin/commerce/operations/page.tsx",
  "src/app/(admin)/admin/commerce/playbooks/page.tsx",
  "src/app/(admin)/admin/commerce/cases/page.tsx",
  "src/app/(admin)/admin/commerce/cases/[id]/page.tsx",
  "src/app/(admin)/admin/commerce/cases/workload/page.tsx",
  "src/app/(admin)/admin/commerce/cases/suggestions/page.tsx",
  "src/app/(admin)/admin/commerce/cases/resolutions/page.tsx",
  "src/app/(admin)/admin/commerce/cases/insights/page.tsx",
];
for (const route of routes) requireFile(route);

console.log("\nNavigation");
const navFiles = [
  "src/app/(admin)/admin/commerce/page.tsx",
  "src/app/(admin)/admin/commerce/cases/page.tsx",
  "src/app/(admin)/admin/commerce/cases/[id]/page.tsx",
  "src/app/(admin)/admin/commerce/cases/workload/page.tsx",
  "src/app/(admin)/admin/commerce/cases/suggestions/page.tsx",
  "src/app/(admin)/admin/commerce/cases/resolutions/page.tsx",
  "src/app/(admin)/admin/commerce/cases/insights/page.tsx",
];
const navTargets = [
  "commerce/cases",
  "commerce/cases/workload",
  "commerce/cases/suggestions",
  "commerce/cases/resolutions",
  "commerce/cases/insights",
];
for (const file of navFiles) {
  for (const target of navTargets) requireContains(file, target);
}

console.log("\nRuntime Layer");
requireContains("src/lib/db/customer-service-cases.ts", "supportCaseInsightsSummary");
requireContains("src/lib/db/customer-service-cases.ts", "supportCaseRecordResolution");
requireContains("src/lib/db/customer-service-cases.ts", "supportCaseSuggestionApply");
requireContains("src/lib/db/customer-service-cases.ts", "supportCaseSlaSummary");

if (failures > 0) {
  console.error(`\n✗ Readiness Check fehlgeschlagen: ${failures} Problem(e).`);
  process.exit(1);
}

console.log("\n✓ Readiness Check bestanden.");
