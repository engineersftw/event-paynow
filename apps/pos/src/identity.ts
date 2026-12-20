import * as oidc from 'openid-client';
import type { LoginAttempt } from './repository';

export interface IdentityProvider {
  authorize(attempt: LoginAttempt): Promise<URL>;
  identify(
    url: URL,
    attempt: LoginAttempt
  ): Promise<{ issuer: string; subject: string; name?: string; email?: string }>;
}

export function googleIdentity(
  origin: string,
  clientId: string,
  clientSecret: string
): IdentityProvider {
  const redirect = new URL('/auth/callback', origin).href;
  let discovery: Promise<oidc.Configuration> | undefined;
  function configuration() {
    discovery ??= oidc
      .discovery(new URL('https://accounts.google.com'), clientId, clientSecret, undefined, {
        execute: [oidc.enableNonRepudiationChecks],
      })
      .catch((error: unknown) => {
        discovery = undefined;
        throw error;
      });
    return discovery;
  }
  return {
    async authorize(attempt) {
      return oidc.buildAuthorizationUrl(await configuration(), {
        redirect_uri: redirect,
        scope: 'openid profile email',
        state: attempt.state,
        nonce: attempt.nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(attempt.verifier),
        code_challenge_method: 'S256',
      });
    },
    async identify(url, attempt) {
      const tokens = await oidc.authorizationCodeGrant(await configuration(), url, {
        expectedState: attempt.state,
        expectedNonce: attempt.nonce,
        pkceCodeVerifier: attempt.verifier,
      });
      const claims = tokens.claims();
      if (!claims) throw new Error('Missing Google identity.');
      const text = (value: unknown) =>
        typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : undefined;
      return {
        issuer: 'https://accounts.google.com',
        subject: claims.sub,
        ...(text(claims.name) && { name: text(claims.name)! }),
        ...(text(claims.email) && { email: text(claims.email)! }),
      };
    },
  };
}
