/**
 * Box blur in two sliding-window passes (horizontal, then vertical), so the cost per pixel
 * does not depend on the radius. Each sample is normalized by the number of samples that
 * fall inside the field; that count is itself separable (columns x rows), so the result
 * matches averaging the full square window, edges included.
 */
export function boxBlur(
  source: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const r = Math.floor(radius);
  if (r < 1 || source.length === 0) return source;

  const horizontal = new Float32Array(source.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let x = 0; x < Math.min(r, width); x++) sum += source[row + x];
    for (let x = 0; x < width; x++) {
      if (x + r < width) sum += source[row + x + r];
      if (x - r > 0) sum -= source[row + x - r - 1];
      horizontal[row + x] = sum / (Math.min(width - 1, x + r) - Math.max(0, x - r) + 1);
    }
  }

  const result = new Float32Array(source.length);
  const sums = new Float64Array(width);
  for (let y = 0; y < Math.min(r, height); y++) {
    for (let x = 0; x < width; x++) sums[x] += horizontal[y * width + x];
  }
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const entering = y + r < height ? (y + r) * width : -1;
    const leaving = y - r > 0 ? (y - r - 1) * width : -1;
    const count = Math.min(height - 1, y + r) - Math.max(0, y - r) + 1;
    for (let x = 0; x < width; x++) {
      if (entering >= 0) sums[x] += horizontal[entering + x];
      if (leaving >= 0) sums[x] -= horizontal[leaving + x];
      result[row + x] = sums[x] / count;
    }
  }

  return result;
}
