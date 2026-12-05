/**
 * Play (docs/SPEC.md, "Care and the daily visit"): tap and hold a shark and it
 * wiggles, with a little heart, for as long as you hold it. Just for fun:
 * it counts for nothing and never changes the face. Pure: seconds and art
 * pixels, no PixiJS.
 */

/** How long a press must stay put on a shark before it becomes play. */
export const HOLD_SECONDS = 0.45;

/** The wiggle: a side-to-side shimmy of whole art pixels, so sprites stay on the grid. */
const SHIMMY = [0, 1, 0, -1] as const;
/** Shimmy steps per second. */
const SHIMMY_RATE = 14;

/** A heart as play starts, then one more every this many seconds while held. */
export const PLAY_HEART_EVERY = 1.5;

/** The shark's sideways offset (art pixels) `clock` seconds into play. */
export function wiggleOffset(clock: number): number {
  return SHIMMY[Math.floor(clock * SHIMMY_RATE) % SHIMMY.length] ?? 0;
}

/** How many hearts rise between `from` and `to` seconds into play (the first at 0). */
export function heartsBetween(from: number, to: number): number {
  const count = (t: number) => (t < 0 ? 0 : Math.floor(t / PLAY_HEART_EVERY) + 1);
  return count(to) - count(from);
}
