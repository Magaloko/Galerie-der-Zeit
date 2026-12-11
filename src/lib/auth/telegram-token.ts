import { createRemoteJWKSet, jwtVerify } from 'jose';

const ISSUER = 'https://oauth.telegram.org';
const TOKEN_ENDPOINT = `${ISSUER}/token`;

/** Adds explicit signature verification without replacing Auth.js PKCE/state/nonce checks. */
export function createTelegramFetch(clientId: string): typeof fetch {
  const keys = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks.json`));
  return async (input, init) => {
    const response = await fetch(input, init);
    const url = input instanceof Request ? input.url : String(input);
    if (url === TOKEN_ENDPOINT && response.ok) {
      const body: unknown = await response.clone().json();
      if (!body || typeof body !== 'object' || !('id_token' in body) || typeof body.id_token !== 'string') {
        throw new Error('Telegram token response is missing an ID token');
      }
      await jwtVerify(body.id_token, keys, {
        issuer: ISSUER,
        audience: clientId,
        algorithms: ['RS256'],
        requiredClaims: ['iss', 'aud', 'sub', 'iat', 'exp'],
      });
    }
    // Auth.js must still consume the original body and validate its flow-bound claims.
    return response;
  };
}
