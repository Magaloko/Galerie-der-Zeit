# Operator Navigation Simplification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `/app` the default operator landing and present a compact core menu with all remaining active modules available in a collapsed advanced section.

**Architecture:** Keep both existing operator shells and all module routes intact. Put redirect selection and menu partitioning into pure, unit-tested helpers; server pages resolve data, while the existing client menu only renders the resolved core and advanced groups.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Vitest, Testing Library, PostgreSQL-backed NextAuth

**Spec:** `docs/superpowers/specs/2026-08-31-operator-navigation-simplification-design.md`

## Global Constraints

- Work directly on `main`; do not create a worktree.
- Do not delete, disable, or migrate any business module or business data.
- Keep `/admin` and every existing module route available.
- Preserve explicit safe deep links below `/admin` and `/app` after login.
- Keep `APP_MODULES` as the source of module keys, links, icons, labels, and core classification.
- Global module flags and personal `hidden_modules` filtering take precedence over core/advanced classification.
- The advanced section is closed by default and omitted when empty.

---

### Task 1: Resolve the operator login destination consistently

**Files:**
- Modify: `src/lib/admin-view.ts`
- Create: `src/lib/__tests__/admin-view.test.ts`
- Modify: `src/app/(auth)/login/actions.ts`
- Modify: `src/lib/auth/login-redirect.ts`
- Modify: `src/app/post-login/page.tsx`

**Interfaces:**
- Produces: `isSafeOperatorPath(value: unknown): value is string`
- Produces: `operatorCallbackFromReferer(value: string | null): string | null`
- Produces: `resolvePostLoginTarget(role: string | null | undefined, fallback: unknown, view: AdminView): string`
- Consumes: existing `ADMIN_VIEW_HOME` and `parseAdminView`

- [ ] **Step 1: Write failing redirect-helper tests**

Create `src/lib/__tests__/admin-view.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  isSafeOperatorPath,
  operatorCallbackFromReferer,
  resolvePostLoginTarget,
} from "@/lib/admin-view";

describe("operator login target", () => {
  it("uses /app as the default admin view", () => {
    expect(resolvePostLoginTarget("admin", null, "app")).toBe("/app");
  });

  it("respects the saved classic view", () => {
    expect(resolvePostLoginTarget("superadmin", undefined, "classic")).toBe("/admin");
  });

  it("preserves safe operator deep links", () => {
    expect(resolvePostLoginTarget("admin", "/admin/coupons", "app"))
      .toBe("/admin/coupons");
    expect(resolvePostLoginTarget("admin", "/app/produkte/neu?copy=1", "classic"))
      .toBe("/app/produkte/neu?copy=1");
  });

  it("rejects external and non-operator callbacks", () => {
    expect(isSafeOperatorPath("//evil.example/admin")).toBe(false);
    expect(isSafeOperatorPath("https://evil.example/admin")).toBe(false);
    expect(isSafeOperatorPath("/kunde")).toBe(false);
    expect(resolvePostLoginTarget("admin", "//evil.example", "app")).toBe("/app");
  });

  it("extracts only safe operator callbacks from the login referer", () => {
    expect(operatorCallbackFromReferer(
      "https://galerie.example/login?callbackUrl=%2Fadmin%2Fcoupons",
    )).toBe("/admin/coupons");
    expect(operatorCallbackFromReferer(
      "https://galerie.example/login?callbackUrl=https%3A%2F%2Fevil.example",
    )).toBeNull();
    expect(operatorCallbackFromReferer("not a URL")).toBeNull();
  });

  it("keeps affiliate and customer role homes", () => {
    expect(resolvePostLoginTarget("affiliate", "/admin", "app")).toBe("/affiliate");
    expect(resolvePostLoginTarget("customer", "/app", "classic")).toBe("/kunde");
  });
});
```

- [ ] **Step 2: Run the test and verify RED**

Run:

```bash
npm test -- --run src/lib/__tests__/admin-view.test.ts
```

Expected: FAIL because `isSafeOperatorPath` and `resolvePostLoginTarget` are not exported.

- [ ] **Step 3: Implement the pure redirect policy**

Add to `src/lib/admin-view.ts`:

```ts
export function isSafeOperatorPath(value: unknown): value is string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return false;
  }
  const path = value.split(/[?#]/, 1)[0];
  return path === "/admin" || path.startsWith("/admin/")
      || path === "/app" || path.startsWith("/app/");
}

export function operatorCallbackFromReferer(value: string | null): string | null {
  if (!value) return null;
  try {
    const callback = new URL(value).searchParams.get("callbackUrl");
    return isSafeOperatorPath(callback) ? callback : null;
  } catch {
    return null;
  }
}

export function resolvePostLoginTarget(
  role: string | null | undefined,
  fallback: unknown,
  view: AdminView,
): string {
  if (role === "affiliate") return "/affiliate";
  if (role === "customer") return "/kunde";
  if (role === "admin" || role === "superadmin") {
    return isSafeOperatorPath(fallback) ? fallback : ADMIN_VIEW_HOME[view];
  }
  return "/";
}
```

- [ ] **Step 4: Carry an explicit callback from the login request**

Replace `src/app/(auth)/login/actions.ts` with a direct call to the shared login helper. Read the same-origin login URL from the server-action request and extract only a validated operator callback:

```ts
"use server";

import { headers } from "next/headers";
import { loginWithRoleRedirect, type LoginResult } from "@/lib/auth/login-redirect";
import { operatorCallbackFromReferer } from "@/lib/admin-view";

export { type LoginResult };

export async function loginAction(
  _prev: LoginResult | null,
  formData: FormData,
): Promise<LoginResult> {
  const requestHeaders = await headers();
  const fallback = operatorCallbackFromReferer(requestHeaders.get("referer")) ?? "";
  return loginWithRoleRedirect(formData, fallback);
}
```

Delete the now-unused `adminLoginAction` export from `src/lib/auth/login-redirect.ts`. Keep `loginWithRoleRedirect` and the affiliate/customer callers unchanged.

- [ ] **Step 5: Use the pure policy in `/post-login`**

Replace the fixed role map in `src/app/post-login/page.tsx` with:

```ts
import { getAdminView, resolvePostLoginTarget } from "@/lib/admin-view";

const requestedFallback = typeof sp.fallback === "string" ? sp.fallback : null;
const session = await auth();
if (!session?.user) redirect("/login?error=session");

const view = await getAdminView();
redirect(resolvePostLoginTarget(session.user.role, requestedFallback, view));
```

- [ ] **Step 6: Run focused and existing auth tests**

Run:

```bash
npm test -- --run src/lib/__tests__/admin-view.test.ts src/lib/__tests__/site-url.test.ts
```

Expected: all tests PASS.

- [ ] **Step 7: Commit Task 1**

```bash
git add src/lib/admin-view.ts src/lib/__tests__/admin-view.test.ts src/app/'(auth)'/login/actions.ts src/lib/auth/login-redirect.ts src/app/post-login/page.tsx
git commit -m "fix(auth): use operator view after login"
```

---

### Task 2: Partition the resolved menu into core and advanced modules

**Files:**
- Modify: `src/lib/app-modules.ts`
- Modify: `src/lib/menu-config.ts`
- Modify: `src/lib/__tests__/menu-config.test.ts`

**Interfaces:**
- Produces: `CORE_OPERATOR_MODULE_KEYS: ReadonlySet<string>`
- Produces: `partitionOperatorMenu(groups: ResolvedGroup[]): { coreGroups: ResolvedGroup[]; advancedGroups: ResolvedGroup[] }`
- Consumes: `ResolvedGroup[]` after global active-module and personal hidden-module filtering

- [ ] **Step 1: Write failing partition tests**

Append to `src/lib/__tests__/menu-config.test.ts`:

```ts
import { partitionOperatorMenu } from "@/lib/menu-config";

describe("partitionOperatorMenu", () => {
  it("keeps operational modules in core and moves the rest to advanced", () => {
    const groups = resolveOperatorMenu(
      ["bestellungen", "produkte", "commerce", "affiliates"],
      null,
    );
    const result = partitionOperatorMenu(groups);

    expect(result.coreGroups.flatMap(g => g.module.map(m => m.key)))
      .toEqual(["bestellungen", "produkte"]);
    expect(result.advancedGroups.flatMap(g => g.module.map(m => m.key)))
      .toEqual(["commerce", "affiliates"]);
  });

  it("does not reintroduce globally or personally filtered modules", () => {
    const groups = resolveOperatorMenu(
      ["bestellungen", "commerce", "newsletter"],
      null,
      ["newsletter"],
    );
    const result = partitionOperatorMenu(groups);
    const all = [...result.coreGroups, ...result.advancedGroups]
      .flatMap(g => g.module.map(m => m.key));

    expect(all).toEqual(["bestellungen", "commerce"]);
    expect(all).not.toContain("newsletter");
  });

  it("omits empty group copies", () => {
    const groups = resolveOperatorMenu(["bestellungen"], null);
    const result = partitionOperatorMenu(groups);

    expect(result.coreGroups).toHaveLength(1);
    expect(result.advancedGroups).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the test and verify RED**

Run:

```bash
npm test -- --run src/lib/__tests__/menu-config.test.ts
```

Expected: FAIL because `partitionOperatorMenu` is not exported.

- [ ] **Step 3: Mark the approved core modules in the registry layer**

Add to `src/lib/app-modules.ts`:

```ts
export const CORE_OPERATOR_MODULE_KEYS: ReadonlySet<string> = new Set([
  "bestellungen",
  "statistiken",
  "produkte",
  "inventory",
  "kategorien",
  "coupons",
  "kunden",
  "leads",
  "kontakt",
  "journal",
  "newsletter",
  "einstellungen",
]);
```

- [ ] **Step 4: Implement order-preserving partitioning**

Update the existing import in `src/lib/menu-config.ts` to include `CORE_OPERATOR_MODULE_KEYS`, then add the function:

```ts
import { APP_MODULES, CORE_OPERATOR_MODULE_KEYS, MODULE_BY_KEY, MENU_GROUP_ORDER } from "@/lib/app-modules";

export function partitionOperatorMenu(groups: ResolvedGroup[]): {
  coreGroups: ResolvedGroup[];
  advancedGroups: ResolvedGroup[];
} {
  const select = (core: boolean): ResolvedGroup[] => groups
    .map(group => ({
      ...group,
      module: group.module.filter(item => CORE_OPERATOR_MODULE_KEYS.has(item.key) === core),
    }))
    .filter(group => group.module.length > 0);

  return { coreGroups: select(true), advancedGroups: select(false) };
}
```

- [ ] **Step 5: Run menu tests**

Run:

```bash
npm test -- --run src/lib/__tests__/menu-config.test.ts src/lib/__tests__/app-modules.test.ts src/lib/__tests__/operator-preferences.test.ts
```

Expected: all tests PASS.

- [ ] **Step 6: Commit Task 2**

```bash
git add src/lib/app-modules.ts src/lib/menu-config.ts src/lib/__tests__/menu-config.test.ts
git commit -m "feat(menu): separate core and advanced modules"
```

---

### Task 3: Render advanced modules in a closed disclosure section

**Files:**
- Modify: `src/app/app/(today)/menu/page.tsx`
- Modify: `src/app/app/(today)/menu/menu-client.tsx`
- Create: `src/lib/__tests__/operator-menu-boundary.test.ts`

**Interfaces:**
- Consumes: `partitionOperatorMenu(groups)` from Task 2
- Changes `MenuClient` props from `groups` to `coreGroups` and `advancedGroups`
- Preserves: hide mode receives all `activeKeys`, so advanced modules can still be individually shown or hidden

- [ ] **Step 1: Write a failing server/client boundary regression test**

Create `src/lib/__tests__/operator-menu-boundary.test.ts`:

```ts
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const PAGE = resolve(process.cwd(), "src/app/app/(today)/menu/page.tsx");
const CLIENT = resolve(process.cwd(), "src/app/app/(today)/menu/menu-client.tsx");

describe("operator menu boundary", () => {
  it("partitions the resolved menu on the server", () => {
    const source = readFileSync(PAGE, "utf8");
    expect(source).toContain("partitionOperatorMenu");
    expect(source).toContain("coreGroups");
    expect(source).toContain("advancedGroups");
  });

  it("renders advanced modules in a closed disclosure", () => {
    const source = readFileSync(CLIENT, "utf8");
    expect(source).toContain("Дополнительно");
    expect(source).toContain("advancedGroups.length > 0");
    expect(source).toMatch(/<details(?![^>]*\sopen)[^>]*>/);
  });
});
```

- [ ] **Step 2: Run the boundary test and verify RED**

Run:

```bash
npm test -- --run src/lib/__tests__/operator-menu-boundary.test.ts
```

Expected: both tests FAIL because the page still passes one `groups` prop and the client has no advanced disclosure.

- [ ] **Step 3: Partition groups in the server page**

In `src/app/app/(today)/menu/page.tsx`:

```ts
import {
  partitionOperatorMenu,
  resolveLabel,
  resolveOperatorMenu,
} from "@/lib/menu-config";

const groups = resolveOperatorMenu(activeKeys, menuConfig, hidden);
const { coreGroups, advancedGroups } = partitionOperatorMenu(groups);

<MenuClient
  badges={badges}
  initialView={prefs?.view_style ?? "tiles"}
  initialTabs={prefs?.module_tabs ?? ["bestellungen", "kunden", "leads"]}
  activeKeys={activeKeys}
  coreGroups={coreGroups}
  advancedGroups={advancedGroups}
  hidden={hidden}
  moduleLabels={moduleLabels}
  protectedKeys={[...PROTECTED_MODULE_KEYS]}
/>
```

- [ ] **Step 4: Render core groups normally and advanced groups in `<details>`**

In `src/app/app/(today)/menu/menu-client.tsx`, change the props to:

```ts
coreGroups: ResolvedGroup[];
advancedGroups: ResolvedGroup[];
```

Extract the existing tile/list group mapping into a local `renderGroups(groups: ResolvedGroup[])` function without changing link, icon, label, or badge behavior. In normal mode render:

```tsx
{renderGroups(coreGroups)}
{advancedGroups.length > 0 && (
  <details className="settings-details">
    <summary className="settings-row settings-summary cursor-pointer">
      <span className="settings-row__body">
        <span className="settings-row__title">Дополнительно</span>
        <span className="settings-row__desc">
          {advancedGroups.flatMap(group => group.module).length} разделов
        </span>
      </span>
      <ChevronDown className="settings-row__chev settings-summary__chev" />
    </summary>
    <div className="space-y-6 px-1 pt-5">
      {renderGroups(advancedGroups)}
    </div>
  </details>
)}
```

Import `ChevronDown` from `lucide-react`. Do not add the `open` attribute. Keep hide mode unchanged so it lists all active keys.

- [ ] **Step 5: Run focused menu tests**

Run:

```bash
npm test -- --run src/lib/__tests__/operator-menu-boundary.test.ts src/lib/__tests__/menu-config.test.ts src/lib/__tests__/app-modules.test.ts src/lib/__tests__/operator-preferences.test.ts
```

Expected: all tests PASS.

- [ ] **Step 6: Commit Task 3**

```bash
git add src/app/app/'(today)'/menu/page.tsx src/app/app/'(today)'/menu/menu-client.tsx src/lib/__tests__/operator-menu-boundary.test.ts
git commit -m "feat(menu): collapse advanced operator modules"
```

---

### Task 4: Full verification, push, deployment, and production smoke test

**Files:**
- Verify only; modify implementation files only if a failing check identifies a defect in this scope

**Interfaces:**
- Consumes all outputs from Tasks 1–3
- Produces a verified `main` commit running in the Coolify production application

- [ ] **Step 1: Run all unit and component tests**

Run:

```bash
npm test -- --run
```

Expected: 0 failed test files and 0 failed tests. DB-gated suites may remain skipped in this command.

- [ ] **Step 2: Run lint**

Run:

```bash
npm run lint
```

Expected: 0 errors. Existing unrelated warnings may remain and must be reported with their count.

- [ ] **Step 3: Run the production build**

Run:

```bash
npm run build
```

Expected: exit code 0 and both `/app` and `/admin` routes present in the route manifest.

- [ ] **Step 4: Inspect repository integrity**

Run:

```bash
git diff --check
git status --short --branch
git log -4 --oneline
```

Expected: no unstaged changes, `main` contains the design commit plus the three implementation commits.

- [ ] **Step 5: Push direct to main**

```bash
git push origin main
```

Expected: `main -> main` and local `main` matches `origin/main`.

- [ ] **Step 6: Deploy the pushed commit through Coolify**

Queue the `ifw5pynmog6mou09fo57wsk6` application deployment and monitor its deployment record until `status=finished`. Confirm the active image tag equals the pushed Git commit and the container state is `running|healthy`.

- [ ] **Step 7: Run production smoke checks**

Run from the VPS:

```bash
curl -fsS --max-time 20 https://galerie.apps.dadakaev.tech/api/health
curl -sS -o /dev/null -w '%{http_code}\n' --max-time 20 https://galerie.apps.dadakaev.tech/app
curl -sS -o /dev/null -w '%{http_code}\n' --max-time 20 'https://galerie.apps.dadakaev.tech/login?callbackUrl=%2Fadmin%2Fcoupons'
```

Expected: health JSON has `status: ok` and database `ok: true`; unauthenticated `/app` returns a login redirect; the login page remains reachable for a safe deep-link callback.

- [ ] **Step 8: Report the deployed behavior**

Report the final commit, test counts, lint errors/warnings, build result, Coolify deployment state, healthcheck result, and the exact visible core module list. Explicitly state that advanced modules and `/admin` remain available.
