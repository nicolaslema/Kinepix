import { describe, expect, it } from "vitest";
import { GridTilt, project } from "./projection";

const options = { enabled: true, tilt: 20, relief: 30, perspective: 1.2, sway: 0, shade: 0.5 };
const settle = (tilt: GridTilt, x: number, y: number, inside = true): GridTilt => {
  for (let i = 0; i < 300; i++) tilt.update(16, { x, y, inside });
  return tilt;
};
const at = (tilt: GridTilt, x: number, y: number, z = 0): number[] => {
  const out = new Float64Array(4);
  project(tilt.getProjection()!, x, y, z, out);
  return Array.from(out);
};

describe("GridTilt", () => {
  it("does nothing when it is off", () => {
    const tilt = settle(new GridTilt({ ...options, enabled: false }, 400, 200), 390, 10);
    expect(tilt.getProjection()).toBeNull();
    expect(tilt.toGrid(12, 34)).toEqual([12, 34]);
  });

  it("is flat with the pointer in the middle, and heights only come closer", () => {
    const tilt = settle(new GridTilt(options, 400, 200), 200, 100);
    expect(at(tilt, 50, 60).slice(0, 3)).toEqual([50, 60, 1]);
    const [x, y, scale] = at(tilt, 50, 60, 30);
    expect(scale).toBeGreaterThan(1);
    expect(x).toBeLessThan(50);
    expect(y).toBeLessThan(60);
  });

  it("looks at the pointer: the side where it is goes away", () => {
    const right = settle(new GridTilt(options, 400, 200), 400, 100);
    expect(at(right, 400, 100)[2]).toBeLessThan(at(right, 0, 100)[2]);
    const bottom = settle(new GridTilt(options, 400, 200), 200, 200);
    expect(at(bottom, 200, 200)[2]).toBeLessThan(at(bottom, 200, 0)[2]);
  });

  it.each([0.6, 1.2, 3])("covers the canvas with its margin, wherever the pointer is (perspective %f)", (perspective) => {
    for (const [px, py] of [[0, 0], [400, 0], [400, 200], [130, 170], [200, 0]]) {
      const tilt = new GridTilt({ ...options, perspective }, 400, 200);
      const [marginX, marginY] = tilt.setGap(10);
      expect([marginX % 10, marginY % 10]).toEqual([0, 0]);
      settle(tilt, px, py);
      for (const [x, y] of [[0, 0], [400, 0], [0, 200], [400, 200], [200, 0], [0, 100]]) {
        const [gridX, gridY] = tilt.toGrid(x, y);
        expect(gridX).toBeGreaterThanOrEqual(-0.01);
        expect(gridX).toBeLessThanOrEqual(400 + 2 * marginX + 0.01);
        expect(gridY).toBeGreaterThanOrEqual(-0.01);
        expect(gridY).toBeLessThanOrEqual(200 + 2 * marginY + 0.01);
      }
    }
  });

  it("needs no margin when it is off or cannot tilt", () => {
    expect(new GridTilt({ ...options, enabled: false }, 400, 200).setGap(10)).toEqual([0, 0]);
    expect(new GridTilt({ ...options, tilt: 0 }, 400, 200).setGap(10)).toEqual([0, 0]);
  });

  it("fades what is far and not what is close", () => {
    const tilt = settle(new GridTilt(options, 400, 200), 400, 100);
    expect(at(tilt, 400, 100)[3]).toBeLessThan(at(tilt, 0, 100)[3]);
    expect(at(tilt, 0, 100, 30)[3]).toBeLessThanOrEqual(1);
  });

  it("finds the point of the grid under a point of the canvas", () => {
    const tilt = settle(new GridTilt(options, 400, 200), 350, 30);
    for (const [x, y] of [[10, 20], [200, 100], [390, 180]]) {
      const [seenX, seenY] = at(tilt, x, y);
      const [gridX, gridY] = tilt.toGrid(seenX, seenY);
      expect(gridX).toBeCloseTo(x, 6);
      expect(gridY).toBeCloseTo(y, 6);
    }
  });

  it("moves smoothly, the same with any step, and sways without a pointer", () => {
    const run = (step: number) => {
      const tilt = new GridTilt(options, 400, 200);
      for (let t = 0; t < 160; t += step) tilt.update(step, { x: 400, y: 100, inside: true });
      return tilt.getProjection()!.sinY;
    };
    expect(run(8)).toBeCloseTo(run(16), 6);
    expect(run(16)).toBeLessThan(Math.sin(20 * Math.PI / 180));
    const swaying = new GridTilt({ ...options, sway: 5 }, 400, 200);
    expect(settle(swaying, 0, 0, false).getProjection()!.sinY).not.toBe(0);
  });
});
