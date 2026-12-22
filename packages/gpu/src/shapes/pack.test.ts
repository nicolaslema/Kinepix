import { describe, expect, it } from "vitest";
import type { Rgb, ShapeContext } from "../types";
import { ShapeBuilder } from "./pack";

function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const context = (count: number, seed = 1): ShapeContext => ({ count, aspect: 1.5, random: seeded(seed) });
const RED: Rgb = [255, 0, 0];
const xs = (positions: Float32Array) => Array.from({ length: positions.length / 4 }, (_, i) => positions[i * 4]);

describe("ShapeBuilder", () => {
  it("orders points by x plus a random offset of up to 0.25", () => {
    const builder = new ShapeBuilder(context(400));
    for (let i = 0; i < 400; i++) builder.add(((i * 37) % 400) / 100 - 2, 0, 0, 0.01, RED);
    const sorted = xs(builder.pack().positions);

    const outOfOrder = sorted.slice(1).filter((x, i) => x < sorted[i]);
    expect(outOfOrder.length).toBeGreaterThan(0);
    let highest = -Infinity;
    for (const x of sorted) {
      highest = Math.max(highest, x);
      expect(highest - x).toBeLessThanOrEqual(0.5);
    }
  });

  it("matches the prototype's cut and sort, including its use of random", () => {
    const points = Array.from({ length: 50 }, (_, i) => Math.sin(i * 7) * 1.4);
    const random = seeded(9);
    const list = points.map((x) => [x, 0]);
    for (let i = list.length - 1; i > 0; i--) {
      const j = (random() * (i + 1)) | 0;
      [list[i], list[j]] = [list[j], list[i]];
    }
    list.length = 20;
    for (const q of list) q[1] = q[0] + (random() - 0.5) * 0.5;
    list.sort((a, b) => a[1] - b[1]);

    const builder = new ShapeBuilder(context(20, 9));
    for (const x of points) builder.add(x, 0, 0, 0.01, RED);
    expect(xs(builder.pack().positions)).toEqual(list.map(([x]) => Math.fround(x)));
  });

  it("always returns the requested count, hiding the pixels left over", () => {
    const builder = new ShapeBuilder(context(10));
    builder.add(0, 0.5, 0, 0.1, RED);
    const { positions, colors } = builder.pack();
    expect(positions).toHaveLength(40);
    expect(colors).toHaveLength(40);
    const hidden = Array.from({ length: 10 }, (_, i) => positions[i * 4 + 1]).filter((y) => y === -2);
    expect(hidden).toHaveLength(9);
  });

  it("fills with stars behind the scene", () => {
    const builder = new ShapeBuilder(context(100));
    builder.fillWithStars([RED, RED, RED]);
    expect(builder.length).toBe(100);
    const { positions } = builder.pack();
    for (let i = 0; i < 100; i++) expect(positions[i * 4 + 2]).toBeLessThanOrEqual(-1);
  });
});
