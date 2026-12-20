type PosRoutingEnv = {
  POS_ORIGIN: string;
  POS_CONTAINER_PLACEMENT?: string;
  POS: {
    getByName(
      name: string,
      options?: { locationHint: 'apac-se' }
    ): { fetch(request: Request): Response | Promise<Response> };
  };
};

export function routePosRequest(request: Request, env: PosRoutingEnv) {
  const url = new URL(request.url);
  if (url.origin !== env.POS_ORIGIN) {
    return new Response('Not found', { status: 404 });
  }

  const mode = env.POS_CONTAINER_PLACEMENT;
  const probe = url.pathname === '/healthz' && url.searchParams.get('placement') === 'apac-se';
  if (probe) {
    if (mode !== 'probe-apac-se' || request.method !== 'GET') {
      return new Response('Not found', { status: 404 });
    }
    // Warm the candidate with a health request that carries no caller headers or session.
    request = new Request(new URL('/healthz', url));
  }

  if (probe || mode === 'apac-se') {
    return env.POS.getByName('storefront-apac-se', { locationHint: 'apac-se' }).fetch(request);
  }
  return env.POS.getByName('storefront').fetch(request);
}
