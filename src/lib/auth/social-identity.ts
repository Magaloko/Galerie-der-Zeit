import { z } from 'zod';

export interface SocialIdentity {
  provider: 'google' | 'telegram';
  subject: string;
  email: string | null;
}

// Only call after provider token/flow validation. Telegram also verifies the JWKS signature.
export function verifiedSocialIdentity(provider: string, profile: Record<string, unknown>): SocialIdentity | null {
  if (typeof profile.sub !== 'string' || !profile.sub || profile.sub.length > 255) return null;
  if (provider === 'telegram' && typeof profile.id === 'number' && Number.isSafeInteger(profile.id) && profile.id > 0) {
    return {provider,subject:String(profile.id),email:null};
  }
  if (provider === 'google' && profile.email_verified === true && z.email().safeParse(profile.email).success) {
    return {provider,subject:profile.sub,email:(profile.email as string).toLowerCase()};
  }
  return null;
}
