import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PixelGridEffect } from "./PixelGridEffect";
import type { MaskTimelineTransitionMode, PixelGridConfig } from "./pixel-grid/types";
import type { PixelCellBuffer } from "./pixel-grid/internal/cell-buffer";

const base: PixelGridConfig = { colors: ["#111111", "#222222"], gap: 10, expandEase: 1, breathSpeed: 1 };
/** Each text is wider than the previous one. */
const WIDTHS: Record<string, number> = { A: 40, B: 100, C: 180 };

const setup = (mode: MaskTimelineTransitionMode = "fade", timeline: PixelGridConfig["maskTimeline"] = {}) => {
  const config: PixelGridConfig = {
    ...base,
    textMasks: Object.keys(WIDTHS).map((text) => ({ id: text, text, strength: 1 })),
    maskTimeline: {
      enabled: true, autoplay: false, loop: false,
      steps: Object.keys(WIDTHS).map((maskId) => ({ maskId, holdMs: 1000, transition: { mode, durationMs: 1000 } })),
      ...timeline
    }
  };
  const onMaskStep = vi.fn();
  const grid = new PixelGridEffect({ mouse: { x: 0, y: 0, inside: false, down: false } }, 200, 100, config, { hover: false, ripple: false }, { onMaskStep });
  const buffer = (): PixelCellBuffer => (grid as unknown as { runtime: { getCellBufferForDebug(): PixelCellBuffer } }).runtime.getCellBufferForDebug();
  const run = (ms: number): void => { for (let t = 0; t < ms; t += 10) grid.update(10); };
  /** Of the cells, and of the pixels that travel over them. */
  const sizes = (): number[] => {
    run(20);
    const travel = (grid as unknown as { runtime: { getTravelForDebug(): { travelers: PixelCellBuffer } | null } }).runtime.getTravelForDebug();
    return [...buffer().size, ...(travel?.travelers.size ?? [])].map((size) => Math.round(size * 100) / 100);
  };
  const step = (): number => grid.getMaskTimelineState().stepIndex;
  run(20);
  return { grid, config, run, sizes, step, onMaskStep, lit: () => sizes().filter((size) => size > 0).length };
};

describe("PixelGridEffect, control of the sequence", () => {
  beforeEach(() => {
    let text = "";
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect() {}, fillText() {},
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }),
      measureText: (next: string) => { text = next; return { width: WIDTHS[text] ?? 0, actualBoundingBoxAscent: 30, actualBoundingBoxDescent: 10 }; }
    } as unknown as CanvasRenderingContext2D);
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(["fade", "morph", "dissolve", "travel"] as const)("freezes a %s transition when it is paused, and finishes it later", (mode) => {
    const { grid, run, sizes, lit, step } = setup(mode, { autoplay: true });
    run(1500);
    grid.pauseMaskTimeline();
    const frozen = sizes();
    run(3000);
    expect(sizes()).toEqual(frozen);
    expect(lit()).toBeGreaterThan(0);
    expect(step()).toBe(0);
    grid.playMaskTimeline();
    run(700);
    expect(step()).toBe(1);
  });

  it("goes to any step with its transition, and does not start the sequence", () => {
    const { grid, run, step, lit, onMaskStep } = setup();
    const first = lit();
    grid.goToMaskStep(2);
    run(500);
    expect(step()).toBe(0);
    expect(lit()).toBeGreaterThan(first);
    run(600);
    expect(step()).toBe(2);
    run(5000);
    expect(grid.getMaskTimelineState()).toEqual({ stepIndex: 2, playing: false });
    expect(onMaskStep.mock.calls).toEqual([[2]]);
    grid.goToMaskStep(0, { animate: false });
    run(10);
    expect(step()).toBe(0);
    expect(lit()).toBe(first);
  });

  it("goes on playing from the new step", () => {
    const { grid, run, step } = setup("fade", { autoplay: true });
    grid.goToMaskStep(1, { animate: false });
    run(2100);
    expect(step()).toBe(2);
  });

  it("changes its mind in the middle of a transition", () => {
    const { grid, run, step } = setup();
    grid.goToMaskStep(1);
    run(300);
    grid.goToMaskStep(2);
    run(1100);
    expect(step()).toBe(2);
  });

  it("ignores steps that do not exist, and grids without a sequence", () => {
    const { grid, run, step } = setup();
    for (const wrong of [-1, 3, 0.5, NaN]) grid.goToMaskStep(wrong);
    grid.seekMaskTimeline(NaN);
    run(1500);
    expect(step()).toBe(0);
    grid.setOptions(base);
    expect(() => { grid.goToMaskStep(1); grid.seekMaskTimeline(1); run(50); }).not.toThrow();
  });

  it.each(["fade", "morph", "dissolve", "travel"] as const)("follows a position in both directions with %s", (mode) => {
    const { grid, sizes, step } = setup(mode);
    const at = (position: number): number[] => { grid.seekMaskTimeline(position); return sizes(); };
    const [first, second, third] = [0, 1, 2].map(at);
    expect(new Set([first, second, third].map((list) => list.filter(Boolean).length)).size).toBe(3);

    const forward = [0, 0.25, 0.5, 0.75, 1, 1.5, 2].map(at);
    const back = [2, 1.5, 1, 0.75, 0.5, 0.25, 0].map(at).reverse();
    expect(forward[0]).toEqual(first);
    expect(forward[4]).toEqual(second);
    expect(forward[6]).toEqual(third);
    expect(back).toEqual(forward);
    expect(forward[2]).not.toEqual(first);
    expect(forward[2]).not.toEqual(second);
    at(1.5);
    expect(step()).toBe(1);
    at(99);
    expect(step()).toBe(2);
    at(-5);
    expect(step()).toBe(0);
  });

  it("stays at its position when the options change or the grid is resized", () => {
    const { grid, config, sizes, step } = setup();
    grid.seekMaskTimeline(0.5);
    const half = sizes();
    grid.setOptions({ ...config, maskTimeline: { ...config.maskTimeline, loop: true } });
    expect(sizes()).toEqual(half);
    grid.resize(220, 100);
    grid.resize(200, 100);
    expect(sizes()).toEqual(half);
    expect(step()).toBe(0);
  });

  it("cuts in the middle between steps that cannot blend", () => {
    const { grid, sizes } = setup("fade", {
      steps: [{ maskId: "A" }, { masks: [{ mask: "text", assetId: "C" }] }].map((step) => ({ ...step, transition: { mode: "fade" as const, durationMs: 1000 } }))
    });
    const at = (position: number) => { grid.seekMaskTimeline(position); return sizes(); };
    expect(at(0.4)).toEqual(at(0));
    expect(at(0.6)).toEqual(at(1));
  });

  it("rests at a position between two steps", () => {
    const { grid, run } = setup();
    grid.seekMaskTimeline(0.5);
    run(100);
    expect(grid.getRenderVersion()).toEqual(expect.any(Number));
    grid.seekMaskTimeline(0.6);
    run(10);
    expect(grid.getRenderVersion()).toBeNull();
  });
});
