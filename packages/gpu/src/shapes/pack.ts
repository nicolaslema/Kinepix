import { CAMERA_DISTANCE } from "../camera";
import type { Rgb, ShapeContext, ShapePoints } from "../types";

const STRIDE = 7; // x, y, z, size, r, g, b

/** Collects the points of a shape and packs them in the order the simulation needs. */
export class ShapeBuilder {
  private readonly data: number[] = [];
  private order: number[] = [];

  constructor(private readonly context: ShapeContext) {}

  get length(): number {
    return this.order.length;
  }

  add(x: number, y: number, z: number, size: number, color: Rgb): void {
    this.order.push(this.data.length / STRIDE);
    this.data.push(x, y, z, size, color[0], color[1], color[2]);
  }

  /** Keeps a random selection when there are more points than pixels. */
  cut(): void {
    const { order } = this;
    const { count, random } = this.context;
    if (order.length <= count) return;
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    order.length = count;
  }

  /** Uses the remaining pixels as distant stars. The second and third colors are less common. */
  fillWithStars(colors: readonly [Rgb, Rgb, Rgb]): void {
    const { aspect, count, random } = this.context;
    while (this.length < count) {
      const z = -1 - random() * 3.5;
      const spread = (CAMERA_DISTANCE - z) / CAMERA_DISTANCE;
      this.add(
        (random() * 2 - 1) * aspect * spread * 1.05,
        (random() * 2 - 1) * spread,
        z,
        0.004 + random() * 0.005,
        random() > 0.8 ? colors[1] : random() > 0.5 ? colors[2] : colors[0]
      );
    }
  }

  /**
   * Sorts the points by x plus a random offset. Pixels keep their index in every shape, so
   * this order is what makes them travel as a flock instead of as noise.
   */
  pack(): ShapePoints {
    return drain(this.packSteps());
  }

  /** `pack`, pausing between its parts. */
  *packSteps(): Generator<void, ShapePoints> {
    this.cut();
    const { data, order } = this;
    const { count, random } = this.context;
    // Pixels without a place wait below the visible area
    while (order.length < count) this.add(0, -2, 0, 0, [0, 0, 0]);

    const keys = new Float64Array(count);
    for (let i = 0; i < count; i++) keys[i] = data[order[i] * STRIDE] + (random() - 0.5) * 0.5;
    yield;
    const sorted = sortedIndices(keys);
    yield;

    const positions = new Float32Array(count * 4);
    const colors = new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) {
      const from = order[sorted[i]] * STRIDE;
      for (let k = 0; k < 4; k++) positions[i * 4 + k] = data[from + k];
      for (let k = 0; k < 3; k++) colors[i * 4 + k] = data[from + 4 + k];
      colors[i * 4 + 3] = 255;
      if (i % 40_000 === 39_999) yield;
    }
    return { positions, colors };
  }
}

/** Runs a generator to the end and returns its result. */
export function drain<T>(steps: Generator<void, T>): T {
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}

/**
 * Indices of `keys` from lowest to highest. Each key is stored as an integer with its index
 * in the lower bits, so a plain numeric sort can be used: it is several times faster than
 * sorting indices with a comparison function, and ties keep their order.
 */
export function sortedIndices(keys: Float64Array): Uint32Array {
  let min = Infinity;
  let max = -Infinity;
  for (const key of keys) {
    if (key < min) min = key;
    if (key > max) max = key;
  }
  const slots = 2 ** Math.ceil(Math.log2(Math.max(2, keys.length)));
  const scale = (2 ** 53 / slots - 1) / (max - min || 1);
  const packed = new Float64Array(keys.length);
  for (let i = 0; i < keys.length; i++) packed[i] = Math.floor((keys[i] - min) * scale) * slots + i;
  packed.sort();
  return Uint32Array.from(packed, (value) => value % slots);
}
