import { describe, expect, it, vi } from "vitest";
import { MaskInfluence } from "../../../influences/Masks/MaskInfluence";
import { TimelineTransitionMaskInfluence } from "./timeline-transition-mask";

class StaticRectMask extends MaskInfluence {
  constructor(
    centerX: number,
    centerY: number,
    width: number,
    height: number,
    value: number
  ) {
    super(centerX, centerY, 1);
    this.width = width;
    this.height = height;
    this.buffer = new Float32Array(width * height);
    this.buffer.fill(value);
  }

  protected onUpdate(): void {}
  protected generateMask(): void {}
}

describe("timeline-transition-mask", () => {
  it("does not stretch a smaller target mask across the whole transition area", () => {
    const fromMask = new StaticRectMask(50, 50, 10, 10, 0);
    const toMask = new StaticRectMask(50, 50, 2, 2, 1);
    const transition = new TimelineTransitionMaskInfluence(
      fromMask,
      toMask,
      100,
      "fade",
      11
    );

    transition.update(50);

    let activeSamples = 0;
    for (let x = 45; x < 55; x++) {
      for (let y = 45; y < 55; y++) if (transition.getInfluence(x, y, 1) > 0.001) activeSamples++;
    }

    expect(activeSamples).toBe(4);
    expect(transition.getInfluence(50, 50, 1)).toBeGreaterThan(0.45);
    expect(transition.getInfluence(46, 46, 1)).toBe(0);
  });

  it("uses union bounds so distant masks can transition without clipping", () => {
    const fromMask = new StaticRectMask(20, 40, 10, 10, 0);
    const toMask = new StaticRectMask(80, 40, 10, 10, 1);
    const transition = new TimelineTransitionMaskInfluence(
      fromMask,
      toMask,
      100,
      "fade",
      22
    );

    transition.update(50);

    expect(transition.getWidth()).toBeGreaterThanOrEqual(70);
    expect(transition.getInfluence(80, 40, 1)).toBeGreaterThan(0.45);
    expect(transition.getInfluence(20, 40, 1)).toBe(0);
  });

  it.each(["fade", "morph", "dissolve"] as const)("%s only reads the masks where a cell asks", (mode) => {
    const [from, to] = [new StaticRectMask(50, 50, 100, 100, 1), new StaticRectMask(50, 50, 100, 100, 0)];
    const reads = [vi.spyOn(from, "getInfluence"), vi.spyOn(to, "getInfluence")];
    const count = () => reads[0].mock.calls.length + reads[1].mock.calls.length;
    const transition = new TimelineTransitionMaskInfluence(from, to, 100, mode, 1);
    transition.update(50);
    transition.refresh();
    expect(count()).toBe(0);
    transition.getInfluence(50, 50, 1);
    expect(count()).toBeLessThanOrEqual(2);
  });

  it("reads each mask once per cell for the whole transition, and again after a refresh", () => {
    const [from, to] = [new StaticRectMask(50, 50, 100, 100, 1), new StaticRectMask(50, 50, 100, 100, 0)];
    const read = vi.spyOn(from, "getInfluence");
    const transition = new TimelineTransitionMaskInfluence(from, to, 100, "fade", 1, 10);
    const frame = () => {
      transition.update(20);
      return Array.from({ length: 100 }, (_, i) => transition.getInfluence(Math.floor(i / 10) * 10, (i % 10) * 10, 2))[55];
    };
    expect([frame(), frame(), frame()].map((value) => Number(value.toFixed(4)))).toEqual([1.6, 1.2, 0.8]);
    expect(read).toHaveBeenCalledTimes(100);
    from.setCenter(250, 50);
    transition.refresh();
    expect(frame()).toBe(0);
    expect(read).toHaveBeenCalledTimes(200);
    // A point between cells is read directly
    expect(transition.getInfluence(243, 47, 1)).toBeCloseTo(0.2, 4);
  });

  it("starts as the first mask, ends as the second one, and dissolves in a fixed order", () => {
    const [from, to] = [new StaticRectMask(50, 50, 100, 100, 1), new StaticRectMask(50, 50, 100, 100, 0)];
    const lit = (elapsed: number, seed = 7) => {
      const transition = new TimelineTransitionMaskInfluence(from, to, 100, "dissolve", seed);
      transition.update(elapsed);
      return Array.from({ length: 100 }, (_, i) => transition.getInfluence(i, i, 1));
    };
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    expect(sum(lit(0))).toBe(100);
    expect(sum(lit(100))).toBe(0);
    expect(sum(lit(50))).toBeGreaterThan(30);
    expect(sum(lit(50))).toBeLessThan(70);
    expect(lit(50)).toEqual(lit(50));
    expect(lit(50)).not.toEqual(lit(50, 8));
    // What has already changed does not go back
    const [early, late] = [lit(30), lit(60)];
    expect(late.every((value, i) => value <= early[i])).toBe(true);
  });

  it("follows masks that move", () => {
    const [from, to] = [new StaticRectMask(50, 50, 10, 10, 1), new StaticRectMask(50, 50, 10, 10, 1)];
    const transition = new TimelineTransitionMaskInfluence(from, to, 100, "fade", 1);
    transition.update(50);
    from.setCenter(200, 50);
    to.setCenter(200, 50);
    transition.refresh();
    expect(transition.getInfluence(200, 50, 1)).toBeCloseTo(1, 6);
    expect(transition.getInfluence(50, 50, 1)).toBe(0);
  });
});
