/** Each pixel starts up to 0.45 later than the first one, depending on its seed. */
export const TRANSITION = `
float transition(float seed, float progress) {
  float start = seed * 0.45;
  return smoothstep(start, start + 0.55, progress);
}`;
