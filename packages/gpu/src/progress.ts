const HOLD = 0.12; // shapes stay still this far from each whole number

const clamp = (value: number, max: number): number => Math.max(0, Math.min(max, value));

/** Index of the first shape of the pair in view. */
export function resolvePair(progress: number, last: number): number {
  return Math.max(0, Math.min(last - 1, Math.floor(clamp(progress, last))));
}

/** Progress inside the pair, from 0 to 1. */
export function resolveProgress(progress: number, last: number): number {
  const local = clamp(progress, last) - resolvePair(progress, last);
  return clamp((local - HOLD) / (1 - 2 * HOLD), 1);
}
