/**
 * Waking (docs/SPEC.md, "Care and the daily visit"). In pet mode (the
 * default) each shark is asleep or awake, and you wake them yourself: tap one
 * to wake it, or wake all the sleeping ones at once.
 *
 * - The morning doze: every shark starts the day asleep, and once woken stays
 *   awake for the rest of the day.
 * - A shark with no fresh price (its market closed, or yesterday's price)
 *   sleeps at the start of every visit; woken, it shows its last mood until
 *   the visit ends.
 *
 * In price board mode nothing is woken: a shark sleeps exactly while it has
 * no fresh price.
 *
 * Pure: no React, no PixiJS.
 */

/** The local calendar day, "YYYY-MM-DD": the morning doze comes once per day. */
export function localDay(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** The sharks woken on a day (Settings.woken). */
export interface Woken {
  day: string;
  ids: string[];
}

/** What decides whether one shark is asleep. */
export interface SleepFacts {
  /** Pet mode (Settings.wakeUp not false); price board mode otherwise. */
  petMode: boolean;
  /** Woken today (saved, so it lasts the day). */
  wokenToday: boolean;
  /** Added today: a new shark arrives awake. */
  newToday: boolean;
  /** No fresh price: its market is closed, or the price is a day old. */
  noFreshPrice: boolean;
  /** Woken during this visit (not saved). */
  wokenThisVisit: boolean;
}

export function isAsleep(f: SleepFacts): boolean {
  if (!f.petMode) return f.noFreshPrice;
  const dozing = !f.wokenToday && !f.newToday;
  const resting = f.noFreshPrice && !f.wokenThisVisit;
  return dozing || resting;
}

/** The ids woken today, from what's saved (an older day's list means none). */
export function wokenOn(woken: Woken | undefined, day: string): ReadonlySet<string> {
  return new Set(woken?.day === day ? woken.ids : []);
}

/** Today's list after waking `ids` (a new day starts a new list). */
export function wakeIds(woken: Woken | undefined, ids: readonly string[], day: string): Woken {
  const before = woken?.day === day ? woken.ids : [];
  return { day, ids: [...new Set([...before, ...ids])] };
}

/** "17 sharks are asleep." and the like: the count for a corner note. */
export function sharksAre(count: number, state: string): string {
  return count === 1 ? `1 shark is ${state}.` : `${count} sharks are ${state}.`;
}
