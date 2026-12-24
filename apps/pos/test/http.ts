import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'vitest';
import { createApp } from '../src/app';
import type { IdentityProvider } from '../src/identity';
import type { PhotoStorage } from '../src/photo-storage';
import type { PosRepository } from '../src/repository';

export const fakeIdentity: IdentityProvider = {
  async authorize(attempt) {
    const url = new URL('https://identity.example/authorize');
    url.searchParams.set('state', attempt.state);
    return url;
  },
  async identify(url) {
    const code = url.searchParams.get('code');
    if (!code || code === 'rejected') throw new Error('Invalid mock code');
    return {
      issuer: 'https://identity.example',
      subject: code,
      name: `User ${code}`,
      email: `${code}@example.com`,
    };
  },
};

export function responseCookie(response: Response, name: string) {
  return response.headers
    .getSetCookie()
    .find((line) => line.startsWith(`${name}=`))
    ?.split(';')[0];
}

export async function httpApp(
  t: TestContext,
  repository: PosRepository,
  mockPath?: string,
  sharedShops = false,
  photos?: PhotoStorage
) {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const identity = mockPath
    ? {
        ...fakeIdentity,
        async authorize(attempt: Parameters<IdentityProvider['authorize']>[0]) {
          const destination = new URL(mockPath, origin);
          destination.searchParams.set('state', attempt.state);
          return destination;
        },
      }
    : fakeIdentity;
  const app = createApp(origin, repository, identity, sharedShops, 'dev', photos);
  server.on('request', (request, response) => {
    const url = new URL(request.url ?? '/', origin);
    if (mockPath && url.pathname === mockPath) {
      const callback = new URL('/auth/callback', origin);
      callback.searchParams.set('state', url.searchParams.get('state') ?? '');
      callback.searchParams.set('code', 'counter-owner');
      response.writeHead(302, { location: callback.href }).end();
      return;
    }
    app(request, response);
  });
  t.onTestFinished(
    () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      })
  );

  function get(path: string, cookie?: string) {
    return fetch(origin + path, { redirect: 'manual', headers: cookie ? { cookie } : {} });
  }

  function post(
    path: string,
    form: Record<string, string>,
    cookie?: string,
    requestOrigin = origin
  ) {
    return fetch(origin + path, {
      method: 'POST',
      redirect: 'manual',
      body: new URLSearchParams(form),
      headers: cookie ? { origin: requestOrigin, cookie } : { origin: requestOrigin },
    });
  }

  function upload(
    path: string,
    fields: Record<string, string>,
    file: { bytes: Uint8Array; name: string; type: string } | undefined,
    cookie?: string
  ) {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    if (file)
      form.append('photo', new Blob([file.bytes as BlobPart], { type: file.type }), file.name);
    return fetch(origin + path, {
      method: 'POST',
      redirect: 'manual',
      body: form,
      headers: cookie ? { origin, cookie } : { origin },
    });
  }

  async function begin() {
    const response = await get('/auth/google');
    assert.equal(response.status, 303);
    const attempt = responseCookie(response, 'pos_login');
    const state = new URL(response.headers.get('location')!).searchParams.get('state')!;
    assert.ok(attempt && state);
    return { attempt, state };
  }

  async function signIn(subject: string) {
    const { attempt, state } = await begin();
    const response = await get(
      `/auth/callback?state=${state}&code=${encodeURIComponent(subject)}`,
      attempt
    );
    assert.equal(response.status, 303);
    const session = responseCookie(response, 'pos_session');
    assert.ok(session);
    return session;
  }

  return { origin, get, post, upload, begin, signIn };
}
