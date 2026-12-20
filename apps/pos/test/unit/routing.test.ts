import { describe, expect, it, vi } from 'vitest';
import { routePosRequest } from '../../deploy/routing';

const origin = 'https://pos.example.test';

function routing(placement?: string) {
  const fetch = vi.fn((_request: Request) => new Response('OK'));
  const getByName = vi.fn(() => ({ fetch }));
  return {
    env: {
      POS_ORIGIN: origin,
      ...(placement === undefined ? {} : { POS_CONTAINER_PLACEMENT: placement }),
      POS: { getByName },
    },
    fetch,
    getByName,
  };
}

describe('POS Container placement', () => {
  it.each([undefined, 'current', 'probe-apac-se'])(
    'keeps checkout on the current instance in mode %s',
    (placement) => {
      const { env, fetch, getByName } = routing(placement);
      const checkout = new Request(`${origin}/payments`, { method: 'POST', body: 'amount=12.50' });
      routePosRequest(checkout, env);
      expect(getByName).toHaveBeenCalledExactlyOnceWith('storefront');
      expect(fetch).toHaveBeenCalledExactlyOnceWith(checkout);
    }
  );

  it('warms only the named candidate in probe mode without forwarding cookies', () => {
    const { env, fetch, getByName } = routing('probe-apac-se');
    const probe = new Request(`${origin}/healthz?placement=apac-se`, {
      headers: { cookie: 'pos_session=test', authorization: 'Bearer test' },
    });
    routePosRequest(probe, env);
    expect(getByName).toHaveBeenCalledExactlyOnceWith('storefront-apac-se', {
      locationHint: 'apac-se',
    });
    const forwarded = fetch.mock.calls[0]?.[0];
    expect(forwarded?.url).toBe(`${origin}/healthz`);
    expect([...forwarded!.headers]).toEqual([]);
    expect(routePosRequest(new Request(probe.url, { method: 'POST' }), env)).toMatchObject({
      status: 404,
    });
    expect(getByName).toHaveBeenCalledTimes(1);
  });

  it('uses the tested candidate for ordinary traffic after cutover', () => {
    const { env, fetch, getByName } = routing('apac-se');
    const checkout = new Request(`${origin}/`);
    routePosRequest(checkout, env);
    expect(getByName).toHaveBeenCalledExactlyOnceWith('storefront-apac-se', {
      locationHint: 'apac-se',
    });
    expect(fetch).toHaveBeenCalledExactlyOnceWith(checkout);
    expect(routePosRequest(new Request(`${origin}/healthz?placement=apac-se`), env)).toMatchObject({
      status: 404,
    });
    expect(routePosRequest(new Request('https://other.example.test/'), env)).toMatchObject({
      status: 404,
    });
    expect(getByName).toHaveBeenCalledTimes(1);
  });
});
