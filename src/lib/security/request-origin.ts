export function sameOriginMutation(request: Request): boolean {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const origin = request.headers.get('origin');
  // Browser mutations send Origin. Absence permits server-side callers;
  // an opaque browser origin ("null") is deliberately rejected.
  if (origin === null || origin === new URL(request.url).origin) return true;
  for (const configured of [process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXTAUTH_URL, process.env.AUTH_URL]) {
    try { if (configured && origin === new URL(configured).origin) return true; }
    catch { /* An invalid deployment URL does not authorize another origin. */ }
  }
  return false;
}
