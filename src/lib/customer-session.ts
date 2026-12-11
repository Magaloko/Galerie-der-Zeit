import { headers } from 'next/headers';
import { auth } from '@/lib/auth/config';
import { getWebAppSession } from '@/lib/telegram/webapp-session';

/** The surface selects between verified identities; it never grants access. */
export async function customerIdForSurface(): Promise<string | null> {
  if ((await headers()).get('x-gdt-surface') === 'telegram') {
    const session = await getWebAppSession();
    return session?.role === 'customer' ? session.subjectId : null;
  }
  const session = await auth();
  return session?.user?.role === 'customer' ? session.user.id : null;
}
