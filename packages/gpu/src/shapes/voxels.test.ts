import { describe, expect, it } from "vitest";
import { voxelShape } from "./voxels";

describe("voxelShape", () => {
  it("generates the surface only, lit from above", () => {
    const cube = voxelShape({
      sample: (x, y, z) => (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 0.3 ? [100, 100, 100] : null),
      scale: 1
    });
    const count = 4000;
    const { positions, colors } = cube.build({ count, aspect: 2, random: Math.random });
    const tones = new Set<number>();
    let inside = 0;
    for (let i = 0; i < count; i++) {
      const [x, y, z, size] = positions.subarray(i * 4, i * 4 + 4);
      if (size === 0) continue;
      tones.add(colors[i * 4]);
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 0.3 - 2 * size) inside++;
    }
    expect(inside).toBe(0);
    expect([...tones].sort((a, b) => a - b)).toEqual([55, 86, 108]);
  });
});
