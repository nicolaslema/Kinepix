import { describe, expect, it } from "vitest";
import { createPixelGridRuntimeState, compactAliveRipples } from "./runtime-state";
import { RippleInfluence } from "../../../influences/RippleInfluence";

describe("pixel-grid runtime-state", () => {
  it("creates stable cache sizes", () => {
    const state = createPixelGridRuntimeState(12);
    expect(state.activeMaskWeightCache.length).toBe(12);
    expect(state.imageMaskWeightCache.length).toBe(12);
    expect(state.textMaskWeightCache.length).toBe(12);
    expect(state.recycledRipples.length).toBe(0);
  });

  it("compacts dead ripples in place", () => {
    const ripples = [
      new RippleInfluence(0, 0, 1, 4, 1, 10),
      new RippleInfluence(0, 0, 1, 4, 1, 10)
    ];
    const ref = ripples;

    ripples[0].update(1000);
    ripples[1].update(1);
    const recycled: RippleInfluence[] = [];
    compactAliveRipples(ripples, recycled);

    expect(ripples).toBe(ref);
    expect(ripples.length).toBe(1);
    expect(recycled.length).toBe(1);
  });
});
