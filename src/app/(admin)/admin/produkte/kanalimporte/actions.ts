'use server';

import { requireAdminSession } from '@/lib/auth/config';
import { convertChannelDraft } from '@/lib/telegram/channel-import-review';
import { redirect } from 'next/navigation';

export async function createChannelShopDraft(data: FormData): Promise<void> {
  const session = await requireAdminSession();
  if (!session?.user?.id) throw new Error('unauthorized');
  const id = String(data.get('id') ?? '');
  if (!/^[\da-f-]{36}$/i.test(id)) throw new Error('invalid-draft-id');
  let productId: string;
  try {
    productId = await convertChannelDraft(id, Number(data.get('revision')), {
      name: data.get('name'), description: data.get('description'), price: data.get('price'),
      currency: data.get('currency'), condition: data.get('condition'), stock: data.get('stock'),
      confirmed: data.get('confirmed') === 'on',
    }, session.user.id);
  } catch {
    // No infrastructure errors or token-bearing download URLs in editor output.
    redirect(`/admin/produkte/kanalimporte/${id}?error=review`);
  }
  redirect(`/admin/produkte/${productId}`);
}
