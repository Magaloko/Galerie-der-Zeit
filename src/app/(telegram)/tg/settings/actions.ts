'use server';
import { revalidatePath } from 'next/cache';
import { saveTelegramSettings } from '@/lib/telegram/notification-settings';

export async function updateNotificationSettings(input: { alerts: boolean; digest: boolean; identityKey: string }) {
  try {
    if (typeof input.identityKey !== 'string' || !input.identityKey) throw new Error('Missing identity');
    const settings = await saveTelegramSettings(input, input.identityKey);
    revalidatePath('/tg/settings');
    return { ok: true as const, settings };
  } catch {
    return { ok: false as const, error: 'Could not save settings. Please reopen the bot and try again.' };
  }
}
