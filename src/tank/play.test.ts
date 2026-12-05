import { describe, expect, it } from 'vitest';
import { PLAY_HEART_EVERY, heartsBetween, wiggleOffset } from './play';

describe('wiggle', () => {
  it('shimmies side to side by whole art pixels, never far', () => {
    const offsets = Array.from({ length: 40 }, (_, i) => wiggleOffset(i / 30));
    expect(offsets.every((o) => Number.isInteger(o) && Math.abs(o) <= 1)).toBe(true);
    expect(new Set(offsets)).toEqual(new Set([-1, 0, 1]));
    expect(wiggleOffset(0)).toBe(0);
  });
});

describe('play hearts', () => {
  it('one as play starts, then one more every so often while held', () => {
    expect(heartsBetween(-1, 0)).toBe(1);
    expect(heartsBetween(0, PLAY_HEART_EVERY - 0.01)).toBe(0);
    expect(heartsBetween(PLAY_HEART_EVERY - 0.01, PLAY_HEART_EVERY)).toBe(1);
    expect(heartsBetween(-1, PLAY_HEART_EVERY * 3 + 0.1)).toBe(4);
  });
});
