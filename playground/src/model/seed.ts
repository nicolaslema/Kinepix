/** Runs with the same seed every time: colors and phases match between grids, so only the options change. */
export function withSeed<T>(create: () => T): T {
  const original = Math.random;
  let s = 7;
  Math.random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    return create();
  } finally {
    Math.random = original;
  }
}
