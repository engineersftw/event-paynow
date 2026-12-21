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
  it.each([undefined, 'current'])(
    'keeps checkout on the current instance in mode %s',
    (placement) => {
      const { env, fetch, getByName } = routing(placement);
      const checkout = new Request(`${origin}/payments`, { method: 'POST', body: 'amount=12.50' });
      routePosRequest(checkout, env);
      expect(getByName).toHaveBeenCalledExactlyOnceWith('storefront');
      expect(fetch).toHaveBeenCalledExactlyOnceWith(checkout);
    }
  );

  it.each([
    ['current', 'storefront'],
    ['apac-se', 'storefront-apac-se'],
  ])('routes health to the serving storefront in mode %s', (placement, storefront) => {
    const { env, fetch, getByName } = routing(placement);
    const health = new Request(`${origin}/healthz`);
    const legacyHealth = new Request(`${origin}/healthz?placement=apac-se`);
    routePosRequest(health, env);
    routePosRequest(legacyHealth, env);
    expect(getByName.mock.calls).toEqual(
      placement === 'apac-se'
        ? [
            [storefront, { locationHint: 'apac-se' }],
            [storefront, { locationHint: 'apac-se' }],
          ]
        : [[storefront], [storefront]]
    );
    expect(fetch.mock.calls).toEqual([[health], [legacyHealth]]);
  });

  it('uses the tested candidate for ordinary traffic after cutover', () => {
    const { env, fetch, getByName } = routing('apac-se');
    const checkout = new Request(`${origin}/`);
    routePosRequest(checkout, env);
    expect(getByName).toHaveBeenCalledExactlyOnceWith('storefront-apac-se', {
      locationHint: 'apac-se',
    });
    expect(fetch).toHaveBeenCalledExactlyOnceWith(checkout);
    expect(routePosRequest(new Request('https://other.example.test/'), env)).toMatchObject({
      status: 404,
    });
    expect(getByName).toHaveBeenCalledTimes(1);
  });
});
