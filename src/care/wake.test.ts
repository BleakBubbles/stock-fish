import { describe, expect, it } from 'vitest';
import { type SleepFacts, isAsleep, localDay, sharksAre, wakeIds, wokenOn } from './wake';

describe('localDay', () => {
  it('is the local calendar date', () => {
    expect(localDay(new Date(2026, 10, 24, 23, 59))).toBe('2026-11-24');
    expect(localDay(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05');
  });
});

describe('isAsleep', () => {
  const awake: SleepFacts = {
    petMode: true,
    wokenToday: true,
    newToday: false,
    noFreshPrice: false,
    wokenThisVisit: false,
  };

  it('dozes each morning until woken, then stays up for the day', () => {
    expect(isAsleep({ ...awake, wokenToday: false })).toBe(true);
    expect(isAsleep(awake)).toBe(false);
  });

  it('never dozes when added today', () => {
    expect(isAsleep({ ...awake, wokenToday: false, newToday: true })).toBe(false);
  });

  it('with no fresh price, sleeps at the start of each visit until woken in it', () => {
    expect(isAsleep({ ...awake, noFreshPrice: true })).toBe(true);
    expect(isAsleep({ ...awake, noFreshPrice: true, wokenThisVisit: true })).toBe(false);
  });

  it('as a price board: no doze, and asleep exactly while there is no fresh price', () => {
    const board = { ...awake, petMode: false, wokenToday: false };
    expect(isAsleep(board)).toBe(false);
    expect(isAsleep({ ...board, noFreshPrice: true })).toBe(true);
    expect(isAsleep({ ...board, noFreshPrice: true, wokenThisVisit: true })).toBe(true);
  });
});

describe('woken today', () => {
  it('collects the sharks woken today, starting over each day', () => {
    const a = wakeIds(undefined, ['x'], '2026-12-05');
    const b = wakeIds(a, ['y', 'x'], '2026-12-05');
    expect(b).toEqual({ day: '2026-12-05', ids: ['x', 'y'] });
    expect([...wokenOn(b, '2026-12-05')]).toEqual(['x', 'y']);
    expect(wokenOn(b, '2026-12-06').size).toBe(0);
    expect(wakeIds(b, ['z'], '2026-12-06')).toEqual({ day: '2026-12-06', ids: ['z'] });
  });
});

describe('sharksAre', () => {
  it('counts for the corner notes', () => {
    expect(sharksAre(1, 'asleep')).toBe('1 shark is asleep.');
    expect(sharksAre(17, 'hungry')).toBe('17 sharks are hungry.');
  });
});
