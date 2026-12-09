import { describe, expect, it } from 'vitest';
import { createTillaProvider, requestTillaKey } from './tilla';
import type { Throttle } from './throttle';
import { ProviderError } from './types';

const NO_THROTTLE: Throttle = { run: (task) => task() };

/** Answers by URL path: a body per lane, or an error. */
function fakeFetch(
  answer: (url: URL) => { status?: number; body: unknown },
  seen: { url: URL; key: string | null }[] = [],
): typeof fetch {
  return (async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    seen.push({ url, key: new Headers(init?.headers).get('X-API-Key') });
    const { status = 200, body } = answer(url);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
}

// Shapes taken from real responses (demo key, 2026-12-06), trimmed.
const DAILY = {
  data: [
    ['2026-12-03', 'AAPL', 349.485, 349.485, 343.72, 346.85, 33694674, 661844, 346.08],
    ['2026-12-04', 'AAPL', 349.76, 350.9199, 344.27, 345.87, 34548109, 642252, 346.93],
  ],
};
const minute = (time: string, close: number) => ({
  data: [[time, 'AAPL', close, close, close, close, 80, 1, close]],
});

const provider = (
  answer: Parameters<typeof fakeFetch>[0],
  seen?: Parameters<typeof fakeFetch>[1],
) => createTillaProvider({ apiKey: 'k', fetch: fakeFetch(answer, seen), throttle: NO_THROTTLE });

describe('tilla provider', () => {
  it('prices today from the newest 1-minute bar, against the last daily close', async () => {
    const seen: { url: URL; key: string | null }[] = [];
    const p = provider(
      (url) => ({
        body: url.pathname.endsWith('/1min') ? minute('2026-12-07 15:30:00', 350) : DAILY,
      }),
      seen,
    );
    const q = await p.getQuote('AAPL');
    expect(q).toMatchObject({
      price: 350,
      previousClose: 345.87,
      tradingDay: '2026-12-07',
      currency: 'USD',
    });
    expect(q.timestamp).toBe(Date.parse('2026-12-07T15:30:00Z'));
    expect(seen.every((s) => s.key === 'k')).toBe(true);
    expect(seen.map((s) => s.url.searchParams.get('kind'))).toEqual(['stocks', 'stocks']);
  });

  it('after the close (or with no 1-minute bars), prices the last finished day', async () => {
    const closed = provider((url) => ({
      body: url.pathname.endsWith('/1min') ? minute('2026-12-04 21:01:00', 345.71) : DAILY,
    }));
    expect(await closed.getQuote('AAPL')).toMatchObject({
      price: 345.87,
      previousClose: 346.85,
      tradingDay: '2026-12-04',
    });
    const thin = provider((url) => ({
      body: url.pathname.endsWith('/1min') ? { data: [] } : DAILY,
    }));
    expect(await thin.getQuote('AAPL')).toMatchObject({ price: 345.87, tradingDay: '2026-12-04' });
  });

  it('asks for crypto against USD as the USDT pair, and refuses other pairs', async () => {
    const seen: { url: URL; key: string | null }[] = [];
    const p = provider(() => ({ body: DAILY }), seen);
    await p.getDailyHistory('BTC/USD', 62);
    expect(seen[0]?.url.searchParams.get('markets')).toBe('BTCUSDT');
    expect(seen[0]?.url.searchParams.get('kind')).toBe('coins');
    await expect(p.getQuote('EUR/CAD')).rejects.toMatchObject({ kind: 'not-found' });
  });

  it('turns error answers into provider errors', async () => {
    const answer = (status: number, error: string) =>
      provider(() => ({ status, body: { error, code: status } })).getQuote('AAPL');
    await expect(answer(401, 'missing API key')).rejects.toMatchObject({ kind: 'auth' });
    await expect(answer(403, 'invalid or revoked key')).rejects.toMatchObject({ kind: 'auth' });
    await expect(answer(404, 'unknown market(s): FOO')).rejects.toMatchObject({
      kind: 'not-found',
    });
    await expect(answer(429, 'rate limit')).rejects.toBeInstanceOf(ProviderError);
    await expect(answer(429, 'rate limit')).rejects.toMatchObject({ kind: 'rate-limit' });
  });

  it('reads an exchange rate, inverting the pair TILLA carries', async () => {
    const p = provider((url) =>
      url.searchParams.get('series') === 'usdcad_close'
        ? { body: { data: [['2026-12-06 06:15:00', 1.25]] } }
        : { status: 403, body: { error: 'no series named cadusd_close at raw/1min' } },
    );
    expect(await p.getExchangeRate?.('USD', 'CAD')).toMatchObject({ rate: 1.25 });
    expect((await p.getExchangeRate?.('CAD', 'USD'))?.rate).toBeCloseTo(0.8, 12);
  });
});

describe('requestTillaKey', () => {
  it('posts for a new key and returns it', async () => {
    const seen: { url: URL; key: string | null }[] = [];
    const key = await requestTillaKey(
      fakeFetch(() => ({ body: { have: false, key: 'tk_live_x', tier: 'free' } }), seen),
    );
    expect(key).toBe('tk_live_x');
    expect(seen[0]?.url.pathname).toBe('/v1/demo_key');
  });

  it('fails plainly when no key comes back', async () => {
    const refused = requestTillaKey(
      fakeFetch(() => ({ status: 429, body: { error: 'one a day' } })),
    );
    await expect(refused).rejects.toMatchObject({ kind: 'unknown', message: 'one a day' });
    await expect(
      requestTillaKey(fakeFetch(() => ({ body: { have: true } }))),
    ).rejects.toBeInstanceOf(ProviderError);
  });
});
