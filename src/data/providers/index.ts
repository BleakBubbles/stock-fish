import type { ProviderId, Settings } from '../model';
import { createMockProvider } from './mock';
import { createTillaProvider } from './tilla';
import { createTwelveDataProvider } from './twelvedata';
import { type MarketDataProvider, ProviderError } from './types';

export * from './types';
export { TILLA_TERMS_URL, requestTillaKey } from './tilla';

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  needsKey: boolean;
  /** Where to get a free key. */
  keyUrl?: string;
  /** The free plan, in a sentence. */
  plan?: string;
}

export const PROVIDERS: readonly ProviderInfo[] = [
  {
    id: 'tilla',
    name: 'TILLA',
    needsKey: true,
    plan: 'Free plan: 10,000 requests a day and 30 days of history. US stocks and funds, and crypto against USD.',
  },
  {
    id: 'twelvedata',
    name: 'Twelve Data',
    needsKey: true,
    keyUrl: 'https://twelvedata.com/pricing',
    plan: 'Free plan: 800 requests a day. Covers most stock markets, currencies and crypto.',
  },
  { id: 'mock', name: 'Demo data (offline, made up)', needsKey: false },
];

/** The provider the settings select, or undefined if it needs a key that isn't set. */
export function providerFromSettings(settings: Settings): MarketDataProvider | undefined {
  switch (settings.provider) {
    case 'mock':
      return createMockProvider();
    case 'twelvedata': {
      const apiKey = settings.apiKeys.twelvedata?.trim();
      return apiKey ? createTwelveDataProvider({ apiKey }) : undefined;
    }
    case 'tilla': {
      const apiKey = settings.apiKeys.tilla?.trim();
      return apiKey ? createTillaProvider({ apiKey }) : undefined;
    }
  }
}

export type KeyTestResult = { ok: true; detail: string } | { ok: false; detail: string };

/** One cheap request (one credit) to check a key works from this browser. */
export async function testProvider(provider: MarketDataProvider): Promise<KeyTestResult> {
  try {
    const q = await provider.getQuote('AAPL');
    return { ok: true, detail: `Works. AAPL is ${q.price.toFixed(2)}.` };
  } catch (e) {
    return { ok: false, detail: describeProviderError(e) };
  }
}

export function describeProviderError(e: unknown): string {
  if (!(e instanceof ProviderError)) return `Something went wrong: ${String(e)}`;
  switch (e.kind) {
    case 'auth':
      return 'The provider rejected this key. Check it was copied in full.';
    case 'rate-limit':
      return 'Too many requests for now. Try again in a minute.';
    case 'plan':
      return 'This needs a paid plan with the provider.';
    case 'not-found':
      return "The provider doesn't recognise that symbol.";
    case 'network':
      return 'Could not reach the provider. Are you online?';
    case 'unknown':
      return `Provider error: ${e.message}`;
  }
}
