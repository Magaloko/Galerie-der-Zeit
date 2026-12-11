import { cookies } from 'next/headers';
import { randomUUID } from 'node:crypto';
import { customerIdForSurface } from '@/lib/customer-session';
import { query } from '@/lib/db';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function wishlistIdentityToken(): Promise<string> {
  const jar = await cookies();
  const token = jar.get('wl_token')?.value;
  const customerId = await customerIdForSurface();
  if (customerId) {
    // Account tokens are server-derived ONLY. Never accept this namespace
    // from a guest cookie, even if the customer UUID is known to the caller.
    const accountToken = `customer:${customerId}`;
    if (token && UUID.test(token)) {
      await query(`INSERT INTO sebo.wunschliste (session_token, produkt_id)
        SELECT $2, produkt_id FROM sebo.wunschliste WHERE session_token = $1
        ON CONFLICT (session_token, produkt_id) DO NOTHING`, [token, accountToken]);
      jar.set('wl_token', '', { httpOnly: true, maxAge: 0, path: '/',
        sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    }
    return accountToken;
  }
  if (token && UUID.test(token)) return token;
  const created = randomUUID();
  jar.set('wl_token', created, { httpOnly: true, maxAge: 365 * 24 * 60 * 60,
    path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  return created;
}
