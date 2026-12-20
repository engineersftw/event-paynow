import { DurableObject } from 'cloudflare:workers';

const port = 3000;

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

  async startAndWait() {
    const container = this.ctx.container;
    if (!container.running) {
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
          PORT: String(port),
        },
      });
    }
    await container.setInactivityTimeout(5 * 60 * 1000);
    const http = container.getTcpPort(port);
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        const response = await http.fetch('http://container/healthz', {
          signal: AbortSignal.timeout(1000),
        });
        await response.body?.cancel();
        if (response.ok) return http;
      } catch {
        // Express may still be starting.
      }
      await scheduler.wait(200);
    }
    throw new Error('POS container did not become ready');
  }
}

export default {
  fetch(request, env) {
    if (new URL(request.url).origin !== env.POS_ORIGIN) {
      return new Response('Not found', { status: 404 });
    }
    return env.POS.getByName('storefront').fetch(request);
  },
};
