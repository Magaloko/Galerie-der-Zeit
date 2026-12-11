import { describe, it, expect } from 'vitest';
import { verifiedSocialIdentity } from '@/lib/auth/social-identity';

describe('verified OIDC profile policy', () => {
  it('maps verified Telegram profile id, never opaque subject or email', () => {
    expect(verifiedSocialIdentity('telegram',{sub:'opaque',id:123,email:'x@example.com'})).toEqual({provider:'telegram',subject:'123',email:null});
    for (const id of [undefined,0,-123,1.5,Number.MAX_SAFE_INTEGER+1,'123']) {
      expect(verifiedSocialIdentity('telegram',{sub:'123',id})).toBeNull();
    }
  });
  it('rejects other providers', () => {
    expect(verifiedSocialIdentity('other',{sub:'x',email:'x@example.com',email_verified:true})).toBeNull();
  });
  it('requires Google email_verified and stable subject', () => {
    expect(verifiedSocialIdentity('google', {sub:'g1',email:'magomed.dadakaev@gmail.com',email_verified:true})).toEqual({provider:'google',subject:'g1',email:'magomed.dadakaev@gmail.com'});
    expect(verifiedSocialIdentity('google', {sub:'g1',email:'x@example.com',email_verified:false})).toBeNull();
    expect(verifiedSocialIdentity('google', {sub:'g1',email:'x@example.com',email_verified:'true'})).toBeNull();
    expect(verifiedSocialIdentity('google', {email:'x@example.com',email_verified:true})).toBeNull();
  });
});
