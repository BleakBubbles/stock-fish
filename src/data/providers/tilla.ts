import { type Throttle, createThrottle } from './throttle';
import {
  type DailyBar,
  type ExchangeRate,
  type MarketDataProvider,
  type Quote,
  ProviderError,
  type ProviderErrorKind,
} from './types';

const BASE_URL = 'https://api.tillacrypto.com';

export interface TillaOptions {
  apiKey: string;
  /** Injectable for tests. */
  fetch?: typeof globalThis.fetch;
  /** Request pacing; defaults to one shared throttle under the free plan's 100 a minute. */
  throttle?: Throttle;
}

const sharedThrottle = createThrottle({ perMinute: 90 });

/** A bar row: [time or date, market, open, high, low, close, ...]. */
type Row = [string, string, number, number, number, number, ...unknown[]];

function kindFor(status: number, message: string): ProviderErrorKind {
  if (status === 404 || /unknown market|no series/i.test(message)) return 'not-found';
  if (status === 401 || /invalid|revoked/i.test(message)) return 'auth';
  if (status === 403) return 'plan';
  if (status === 429) return 'rate-limit';
  return 'unknown';
}

/** BTC/USD → coins BTCUSDT (Binance's USDT pairs stand in for USD); AAPL → stocks AAPL. */
function marketOf(symbol: string): { market: string; kind: 'stocks' | 'coins' } {
  const [base, quote] = symbol.split('/');
  if (quote === undefined) return { market: symbol, kind: 'stocks' };
  if (quote === 'USD' && base) return { market: `${base}USDT`, kind: 'coins' };
  throw new ProviderError('not-found', `TILLA has no ${symbol}: only crypto against USD`);
}

const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The trading day of a bar time: New York's date for stocks, UTC's for crypto. */
function dayOf(ms: number, kind: 'stocks' | 'coins'): string {
  if (kind === 'coins') return isoDate(ms);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(ms);
}

/**
 * TILLA adapter (https://tillacrypto.com). Free plan: 100 requests a minute,
 * 10,000 a day, 30 days of history; a free key comes from POST /v1/demo_key
 * with no account. Browser requests are allowed (CORS checked 2026-12-06).
 * Stock bars come from Alpaca: daily bars from the whole market, 1-minute bars
 * from IEX (about 2,300 of the larger stocks and funds have them). No
 * profiles, no forex holdings.
 */
export function createTillaProvider(options: TillaOptions): MarketDataProvider {
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const throttle = options.throttle ?? sharedThrottle;

  async function get(path: string, params: Record<string, string>): Promise<unknown> {
    const url = new URL(path, BASE_URL);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    let response: Response;
    try {
      response = await throttle.run(() =>
        doFetch(url.toString(), { headers: { 'X-API-Key': options.apiKey } }),
      );
    } catch (e) {
      throw new ProviderError('network', `Could not reach TILLA: ${(e as Error).message}`);
    }
    const body: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const error = (body as { error?: unknown } | undefined)?.error;
      const message = typeof error === 'string' ? error : `TILLA returned HTTP ${response.status}`;
      throw new ProviderError(kindFor(response.status, message), message);
    }
    return body;
  }

  async function bars(lane: 'daily' | '1min', symbol: string, params: Record<string, string>) {
    const { market, kind } = marketOf(symbol);
    const body = (await get(`/v1/free/bars/${lane}`, { markets: market, kind, ...params })) as {
      data?: Row[];
    };
    return { kind, rows: body.data ?? [] };
  }

  /** Daily bars from `start` (YYYY-MM-DD), oldest first. */
  async function daily(symbol: string, start: string): Promise<DailyBar[]> {
    const { rows } = await bars('daily', symbol, { start });
    return rows.map((r) => ({ date: r[0].slice(0, 10), close: r[5] }));
  }

  return {
    id: 'tilla',

    async getQuote(symbol: string): Promise<Quote> {
      const [days, minute] = await Promise.all([
        daily(symbol, isoDate(Date.now() - 10 * 86_400_000)),
        bars('1min', symbol, { limit: '1' }),
      ]);
      const last = days.at(-1);
      const bar = minute.rows.at(-1);
      const minuteAt = bar ? Date.parse(`${bar[0].replace(' ', 'T')}Z`) : undefined;
      const minuteDay = minuteAt === undefined ? undefined : dayOf(minuteAt, minute.kind);
      const base = {
        symbol,
        currency: 'USD',
        ...(minute.kind === 'coins' ? { exchange: 'Binance' } : {}),
      };

      // A 1-minute bar newer than the last daily bar is today's price so far.
      if (bar && minuteAt !== undefined && minuteDay && (!last || minuteDay > last.date)) {
        if (!last) throw new ProviderError('unknown', `TILLA: no previous close for ${symbol}`);
        return {
          ...base,
          price: bar[5],
          previousClose: last.close,
          timestamp: minuteAt,
          tradingDay: minuteDay,
        };
      }
      // Otherwise the last finished day, priced from the whole market.
      const before = days.at(-2);
      if (!last || !before)
        throw new ProviderError('not-found', `TILLA has no recent prices for ${symbol}`);
      return {
        ...base,
        price: last.close,
        previousClose: before.close,
        timestamp:
          minuteDay === last.date && minuteAt !== undefined ? minuteAt : Date.parse(last.date),
        tradingDay: last.date,
      };
    },

    async getDailyHistory(symbol: string, days: number): Promise<DailyBar[]> {
      // Calendar days for `days` trading days, with room for holidays; the free plan clips to 30.
      const start = isoDate(Date.now() - Math.ceil(days * 1.5 + 7) * 86_400_000);
      return (await daily(symbol, start)).slice(-days);
    },

    async getExchangeRate(from: string, to: string): Promise<ExchangeRate> {
      const latest = async (pair: string) => {
        const body = (await get('/v1/free/raw/1min', { series: `${pair}_close`, limit: '1' })) as {
          data?: [string, number][];
        };
        const row = body.data?.at(-1);
        if (!row) throw new ProviderError('not-found', `TILLA has no ${pair} rate`);
        return { rate: row[1], timestamp: Date.parse(`${row[0].replace(' ', 'T')}Z`) };
      };
      const pair = `${from}${to}`.toLowerCase();
      try {
        return { from, to, ...(await latest(pair)) };
      } catch (e) {
        if (!(e instanceof ProviderError) || e.kind !== 'not-found') throw e;
        // Only one direction of each pair exists (usdcad, not cadusd).
        const inverse = await latest(`${to}${from}`.toLowerCase());
        return { from, to, rate: 1 / inverse.rate, timestamp: inverse.timestamp };
      }
    },
  };
}

/** TILLA's terms, which getting a key agrees to. */
export const TILLA_TERMS_URL = 'https://tillacrypto.com/#d-terms';

/**
 * A new free key from POST /v1/demo_key: no account, one per person a day.
 * Only on the user's tap, since it agrees to TILLA's terms for them.
 */
export async function requestTillaKey(
  doFetch: typeof globalThis.fetch = globalThis.fetch.bind(globalThis),
): Promise<string> {
  let response: Response;
  try {
    response = await doFetch(`${BASE_URL}/v1/demo_key`, { method: 'POST' });
  } catch (e) {
    throw new ProviderError('network', `Could not reach TILLA: ${(e as Error).message}`);
  }
  const body = (await response.json().catch(() => undefined)) as
    { key?: unknown; error?: unknown } | undefined;
  if (response.ok && typeof body?.key === 'string' && body.key) return body.key;
  const message =
    typeof body?.error === 'string' ? body.error : `TILLA gave no key (HTTP ${response.status})`;
  // 'unknown' shows TILLA's own reason (such as one key a day), not "try again in a minute".
  throw new ProviderError('unknown', message);
}
