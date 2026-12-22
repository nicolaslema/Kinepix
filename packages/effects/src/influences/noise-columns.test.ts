import { describe, expect, it } from "vitest";
import { OrganicNoiseInfluence, OrganicNoisePattern } from "./OrganicNoiseInfluence";

const patterns: OrganicNoisePattern[] = ["waves", "perlin", "cells", "turbulence"];

describe("OrganicNoiseInfluence.getColumn", () => {
  // 7.3 is not exactly representable, so diagonals of the waves pattern round differently.
  it.each(patterns.flatMap((pattern) => [6, 7.3].flatMap((gap) => (["none", "radial"] as const).map((falloff) => ({ pattern, gap, falloff })))))(
    "matches getInfluence exactly: $pattern, gap $gap, falloff $falloff",
    ({ pattern, gap, falloff }) => {
      const [columns, rows] = [40, 30];
      const influence = new OrganicNoiseInfluence(130, 90, 120, 0.4, 0.002, pattern, 2.7, "center", falloff, 5);
      const ys = Float32Array.from({ length: rows }, (_, row) => row * gap);
      const out = new Float64Array(rows);

      for (const delta of [16, 900, 700000]) {
        influence.update(delta);
        for (let index = 0; index < columns; index++) {
          const x = Math.fround(index * gap);
          influence.getColumn({ x, index, columns, ys, from: 0, to: rows - 1 }, gap, out);
          const expected = Array.from(ys, (y) => influence.getInfluence(x, y, gap));
          expect(Array.from(out)).toEqual(expected);
        }
      }
    }
  );
});
