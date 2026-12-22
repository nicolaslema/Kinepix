/** The same seed for every grid: colors and phases match between them, so only the options change. */
export function startSeed(): () => void {
  const original = Math.random;
  let s = 7;
  Math.random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => {
    Math.random = original;
  };
}

export function withSeed<T>(create: () => T): T {
  const stop = startSeed();
  try {
    return create();
  } finally {
    stop();
  }
}
