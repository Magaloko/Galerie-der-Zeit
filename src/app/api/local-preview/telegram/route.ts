import { localPreviewEnabled, localTelegramScript } from '@/lib/local-preview';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const host = request.headers.get('host');
  if (!localPreviewEnabled() || !['localhost:3010', '127.0.0.1:3010'].includes(host ?? '')) {
    return new Response(null, { status: 404 });
  }
  return new Response(localTelegramScript(), {
    headers: { 'Content-Type': 'application/javascript', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
