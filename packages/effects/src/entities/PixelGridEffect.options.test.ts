import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PixelGridEffect } from "./PixelGridEffect";
import { PixelCellBuffer } from "./pixel-grid/internal/cell-buffer";
import { PixelGridConfig, PixelGridInfluenceOptions } from "./pixel-grid/types";

const base: PixelGridConfig = {
  colors: ["#111111", "#222222", "#333333"],
  gap: 10,
  expandEase: 0.2,
  breathSpeed: 1,
  organicNoise: { enabled: true, falloff: "none" }
};
const bufferOf = (effect: PixelGridEffect): PixelCellBuffer =>
  (effect as unknown as { runtime: { getCellBufferForDebug(): PixelCellBuffer } }).runtime.getCellBufferForDebug();
const cssOf = (effect: PixelGridEffect): string[] => {
  const { color, colors } = bufferOf(effect);
  return Array.from(color, (n) => colors.css[n]);
};
const run = (effect: PixelGridEffect, frames: number): void => {
  for (let i = 0; i < frames; i++) effect.update(16);
};

describe("PixelGridEffect.setOptions", () => {
  let images: Array<{ width: number; height: number; onload: (() => void) | null }> = [];
  let drawnTexts: string[] = [];

  beforeEach(() => {
    images = [];
    drawnTexts = [];
    vi.stubGlobal("Image", class {
      width = 0;
      height = 0;
      src = "";
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        images.push(this);
      }
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: () => {},
      drawImage: () => {},
      fillText: (text: string) => drawnTexts.push(text),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4).fill(255)
      }),
      measureText: () => ({ width: 60, actualBoundingBoxAscent: 30, actualBoundingBoxDescent: 10 })
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const create = (config: Partial<PixelGridConfig> = {}, influence?: PixelGridInfluenceOptions, mouse = {}) => {
    const engine = { mouse: { x: 100, y: 50, inside: false, down: false, ...mouse }, setClearColor: vi.fn() };
    return { engine, effect: new PixelGridEffect(engine, 200, 100, { ...base, ...config }, influence) };
  };

  it("changes nothing when the options are the same", () => {
    const random = vi.spyOn(Math, "random");
    let seed = 1;
    random.mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const effects = { paletteCycle: { enabled: true }, waveWobble: { enabled: true }, dissolve: { enabled: true } };
    const a = create({ effects }).effect;
    seed = 1;
    const b = create({ effects }).effect;
    run(a, 20);
    run(b, 20);
    b.setOptions({ ...base, effects: structuredClone(effects) });
    run(a, 5);
    run(b, 5);
    for (const field of ["size", "targetSize", "offsetX", "opacity", "color"] as const) {
      expect(Array.from(bufferOf(b)[field])).toEqual(Array.from(bufferOf(a)[field]));
    }
  });

  it("keeps sizes, breathing phases and ripples, and applies the new values from the next frame", () => {
    const { effect } = create({}, { hover: false, ripple: true });
    effect.triggerRipple(100, 50);
    run(effect, 10);
    const before = { size: bufferOf(effect).size.slice(), phase: bufferOf(effect).breathPhase.slice() };

    effect.setOptions({ ...base, organicNoise: { enabled: false }, rippleEffects: { speed: 2 } });

    expect(bufferOf(effect).size).toEqual(before.size);
    expect(bufferOf(effect).breathPhase).toEqual(before.phase);
    expect(effect.getDebugSnapshot().activeRipples).toBe(1);
    run(effect, 600);
    expect(bufferOf(effect).size.every((size) => size < 0.001)).toBe(true);
  });

  it("swaps each color for the one in the same place of the new palette", () => {
    const { effect } = create();
    run(effect, 1);
    const before = cssOf(effect);
    effect.setOptions({ ...base, colors: ["#aa0000", "#00bb00", "#0000cc"] });
    run(effect, 1);
    const pairs: Record<string, string> = { "#111111": "#aa0000", "#222222": "#00bb00", "#333333": "#0000cc" };
    expect(cssOf(effect)).toEqual(before.map((color) => pairs[color]));
  });

  it("uses every color of a longer palette, and does not pile up old colors", () => {
    const { effect } = create();
    for (let i = 0; i < 3000; i++) {
      effect.setOptions({ ...base, colors: [`#${(i + 0x100000).toString(16)}`, "#ffffff", "#eeeeee", "#dddddd"] });
    }
    run(effect, 1);
    expect(new Set(cssOf(effect)).size).toBe(4);
    expect(bufferOf(effect).colors.css.length).toBeLessThan(1100);
  });

  it("carries sizes to the new grid by position when the gap changes", () => {
    const { effect } = create({ organicNoise: undefined }, undefined, { x: 150, y: 50, inside: true });
    run(effect, 60);
    const share = (x: number, y: number, gap: number) =>
      bufferOf(effect).size[(x / gap) * (100 / gap) + y / gap] / gap;
    const lit = share(150, 50, 10);
    expect(lit).toBeGreaterThan(0.5);

    effect.setOptions({ ...base, organicNoise: undefined, gap: 5 });

    expect(bufferOf(effect).count).toBe(40 * 20);
    expect(share(150, 50, 5)).toBeCloseTo(lit, 5);
    expect(share(0, 0, 5)).toBeLessThan(lit / 2);
    expect(() => run(effect, 5)).not.toThrow();
  });

  it("does not reload an image when its other options change", () => {
    const imageMask = { src: "a.png", scale: 1, sampleMode: "alpha" as const };
    const { effect } = create({ organicNoise: undefined, imageMask, initialMask: "image" }, { hover: false });
    images[0].width = images[0].height = 20;
    images[0].onload?.();
    run(effect, 1);
    const lit = () => bufferOf(effect).targetSize.filter((size) => size > 0).length;
    const small = lit();

    effect.setOptions({ ...base, organicNoise: undefined, imageMask: { ...imageMask, scale: 4 }, initialMask: "image" });
    run(effect, 1);
    expect(images).toHaveLength(1);
    expect(lit()).toBeGreaterThan(small);

    effect.setOptions({ ...base, organicNoise: undefined, imageMask: { ...imageMask, src: "b.png" }, initialMask: "image" });
    expect(images).toHaveLength(2);
  });

  it("draws a changed text again, and only then", () => {
    const textMask = { text: "UNO" };
    const { effect } = create({ textMask, initialMask: "text" });
    drawnTexts = [];
    effect.setOptions({ ...base, gap: 9, textMask: { ...textMask }, initialMask: "text" });
    expect(drawnTexts).toEqual([]);
    effect.setOptions({ ...base, textMask: { text: "DOS" }, initialMask: "text" });
    expect(drawnTexts).toEqual(["DOS"]);
  });

  it("adds and removes masks", () => {
    const { effect } = create({ organicNoise: undefined }, { hover: false });
    const lit = () => bufferOf(effect).targetSize.some((size) => size > 0);
    run(effect, 1);
    expect(lit()).toBe(false);
    effect.setOptions({ ...base, organicNoise: undefined, textMask: { text: "A" }, initialMask: "text" });
    run(effect, 1);
    expect(lit()).toBe(true);
    effect.setOptions({ ...base, organicNoise: undefined });
    run(effect, 1);
    expect(lit()).toBe(false);
  });

  describe("sequence", () => {
    const sequence = (holdMs = 100, extra = {}): Partial<PixelGridConfig> => ({
      textMasks: [{ id: "a", text: "A" }, { id: "b", text: "B" }, { id: "c", text: "C" }],
      maskTimeline: {
        enabled: true,
        loop: false,
        steps: [
          { maskId: "a", holdMs, transition: { mode: "morph", durationMs: 200 } },
          { maskId: "b", holdMs: 5000 },
          { maskId: "c", holdMs: 5000 }
        ],
        ...extra
      }
    });

    it("keeps its step when an unrelated option or the sequence itself changes", () => {
      const { effect } = create(sequence());
      run(effect, 40);
      expect(effect.getMaskTimelineState()).toEqual({ playing: true, stepIndex: 1 });
      effect.setOptions({ ...base, ...sequence(), gap: 8 });
      expect(effect.getMaskTimelineState()).toEqual({ playing: true, stepIndex: 1 });
      effect.setOptions({ ...base, ...sequence(300) });
      expect(effect.getMaskTimelineState()).toEqual({ playing: true, stepIndex: 1 });
      effect.pauseMaskTimeline();
      effect.setOptions({ ...base, ...sequence(400) });
      expect(effect.getMaskTimelineState()).toEqual({ playing: false, stepIndex: 1 });
    });

    it("continues a transition where it was", () => {
      const reference = create(sequence()).effect;
      const changed = create(sequence()).effect;
      run(reference, 12); // 192 ms: inside the transition
      run(changed, 12);
      changed.setOptions({ ...base, ...sequence(100, { loop: true }) });
      expect(changed.getMaskTimelineState().stepIndex).toBe(0);
      const frames = (effect: PixelGridEffect) => {
        let count = 0;
        while (effect.getMaskTimelineState().stepIndex === 0 && count < 100) {
          run(effect, 1);
          count++;
        }
        return count;
      };
      expect(frames(changed)).toBe(frames(reference));
    });

    it("starts over when its current step no longer exists", () => {
      const { effect } = create(sequence());
      run(effect, 40);
      effect.setOptions({ ...base, ...sequence(100, { steps: [{ maskId: "c", holdMs: 100 }] }) });
      expect(effect.getMaskTimelineState().stepIndex).toBe(0);
      expect(() => run(effect, 40)).not.toThrow();
    });
  });

  it("turns effects on and off without restarting the others", () => {
    const { effect } = create({ effects: { waveWobble: { enabled: true, scope: "all" } } });
    run(effect, 30);
    const offset = bufferOf(effect).offsetX[50];
    effect.setOptions({ ...base, effects: { waveWobble: { enabled: true, scope: "all", amplitude: 12 }, dissolve: { enabled: true } } });
    run(effect, 1);
    // Double the amplitude, one frame later: restarting the clock would give another phase.
    expect(Math.abs(bufferOf(effect).offsetX[50] - offset * 2)).toBeLessThan(0.3);
    effect.setOptions({ ...base });
    run(effect, 1);
    expect(bufferOf(effect).offsetX.every((value) => value === 0)).toBe(true);
  });

  it("wakes up a grid at rest", () => {
    const { effect } = create({ organicNoise: undefined }, { hover: false });
    run(effect, 100);
    effect.setOptions({ ...base });
    run(effect, 5);
    expect(bufferOf(effect).size.some((size) => size > 0)).toBe(true);
  });

  it("changes influenceOptions, or keeps them when omitted", () => {
    const { effect } = create({}, { hover: false, ripple: false });
    effect.setOptions({ ...base, gap: 9 });
    effect.triggerRipple(50, 50);
    expect(effect.getDebugSnapshot().activeRipples).toBe(0);
    effect.setOptions({ ...base }, { ripple: true });
    effect.triggerRipple(50, 50);
    expect(effect.getDebugSnapshot().activeRipples).toBe(1);
  });

  it("applies canvasBackground only when it changes, and repeats no warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { engine, effect } = create({ canvasBackground: "#000", gap: -1 });
    expect(warn).toHaveBeenCalledTimes(1);
    effect.setCanvasBackground("#abc");
    effect.setOptions({ ...base, canvasBackground: "#000", gap: -1, expandEase: 0.3 });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(engine.setClearColor).toHaveBeenLastCalledWith("#abc");
    effect.setOptions({ ...base, canvasBackground: "#fff" });
    expect(engine.setClearColor).toHaveBeenLastCalledWith("#fff");
  });
});
