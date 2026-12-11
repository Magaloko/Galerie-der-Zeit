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
