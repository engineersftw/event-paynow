import { DurableObject } from 'cloudflare:workers';
import { replaceIfStale } from './container-build.mjs';
import { routePosRequest } from './routing.ts';

const port = 3000;
const photoNames = [
  'POS_PHOTOS_ENDPOINT',
  'POS_PHOTOS_BUCKET',
  'POS_PHOTOS_ACCESS_KEY_ID',
  'POS_PHOTOS_SECRET_ACCESS_KEY',
];

export class PosContainer extends DurableObject {
  async fetch(request) {
    this.starting ??= this.startAndWait().finally(() => {
      this.starting = undefined;
    });
    const http = await this.starting;
    const url = new URL(request.url);
    url.protocol = 'http:';
    url.host = 'container';
    const forwarded = new Request(url, request);
    forwarded.headers.delete('host');
    return http.fetch(forwarded);
  }

  startContainer() {
    const container = this.ctx.container;
    const { DATABASE_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, POS_ORIGIN } = this.env;
    if (!DATABASE_URL || !GOOGLE_CLIENT_SECRET || !GOOGLE_CLIENT_ID || !POS_ORIGIN) {
      throw new Error('Missing POS runtime configuration');
    }
    container.start({
      image: container.images.base,
      instance: 'lite',
      enableInternet: true,
      env: {
        DATABASE_URL,
        GOOGLE_CLIENT_ID,
        GOOGLE_CLIENT_SECRET,
        POS_ORIGIN,
        POS_SHARED_SHOPS: this.env.POS_SHARED_SHOPS ?? 'false',
        POS_BUILD: this.env.POS_BUILD ?? 'dev',
        // Photo storage is optional: pass the settings on only when all of them exist.
        ...(photoNames.every((name) => this.env[name])
          ? Object.fromEntries(photoNames.map((name) => [name, this.env[name]]))
          : {}),
        PORT: String(port),
      },
    });
  }

  /** Waits until Express answers /healthz and returns the build it reports ('' when none). */
  async waitUntilReady() {
    const http = this.ctx.container.getTcpPort(port);
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        const response = await http.fetch('http://container/healthz', {
          signal: AbortSignal.timeout(1000),
        });
        await response.body?.cancel();
        if (response.ok) return response.headers.get('x-pos-build') ?? '';
      } catch {
        // Express may still be starting.
      }
      await scheduler.wait(200);
    }
    throw new Error('POS container did not become ready');
  }

  async startAndWait() {
    const container = this.ctx.container;
    if (!container.running) this.startContainer();
    await container.setInactivityTimeout(5 * 60 * 1000);
    // A container that outlived a release keeps its old environment, so replace it.
    await replaceIfStale({
      container,
      expected: this.env.POS_BUILD,
      reported: await this.waitUntilReady(),
      start: () => this.startContainer(),
      ready: () => this.waitUntilReady(),
      wait: (ms) => scheduler.wait(ms),
    });
    return container.getTcpPort(port);
  }
}

export default { fetch: routePosRequest };
