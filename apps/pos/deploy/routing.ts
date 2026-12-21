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

  if (env.POS_CONTAINER_PLACEMENT === 'apac-se') {
    return env.POS.getByName('storefront-apac-se', { locationHint: 'apac-se' }).fetch(request);
  }
  return env.POS.getByName('storefront').fetch(request);
}
