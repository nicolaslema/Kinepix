import { describe, expect, it } from "vitest";
import { resolvePair, resolveProgress } from "./progress";

describe("progress", () => {
  it.each([
    [0, 0, 0],
    [0.12, 0, 0],
    [0.5, 0, 0.5],
    [0.88, 0, 1],
    [1, 1, 0],
    [2.5, 2, 0.5],
    [3, 2, 1],
    [-4, 0, 0],
    [99, 2, 1]
  ])("%f of four shapes is pair %i at %f", (progress, pair, local) => {
    expect(resolvePair(progress, 3)).toBe(pair);
    expect(resolveProgress(progress, 3)).toBeCloseTo(local, 10);
  });

  it("holds still with a single shape", () => {
    expect(resolvePair(1, 0)).toBe(0);
    expect(resolveProgress(1, 0)).toBe(0);
  });
});
