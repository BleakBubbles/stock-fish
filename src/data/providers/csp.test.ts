import { expect, it } from 'vitest';
import headers from '../../../public/_headers?raw';
import tilla from './tilla.ts?raw';
import twelvedata from './twelvedata.ts?raw';

// The dev server doesn't send public/_headers, so a missing host only breaks the live site.
it.each([
  ['tilla', tilla],
  ['twelvedata', twelvedata],
])('the live site may connect to %s', (_id, source) => {
  const host = /BASE_URL = '([^']+)'/.exec(source)?.[1];
  const connect = /Content-Security-Policy:.*connect-src ([^;]+)/.exec(headers)?.[1];
  expect(host).toBeDefined();
  expect(connect?.split(' ')).toContain(host);
});
