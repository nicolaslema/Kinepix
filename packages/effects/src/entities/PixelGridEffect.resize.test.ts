import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PixelGridEffect } from "./PixelGridEffect";
import { PixelCellBuffer } from "./pixel-grid/internal/cell-buffer";
import { PixelGridConfig } from "./pixel-grid/types";

const engine = { mouse: { x: 0, y: 0, inside: false, down: false } };
const base: PixelGridConfig = {
  colors: ["#111111", "#222222", "#333333", "#444444"],
  gap: 10,
  expandEase: 0.2,
  breathSpeed: 1
};
const bufferOf = (effect: PixelGridEffect): PixelCellBuffer =>
  (effect as unknown as { runtime: { getCellBufferForDebug(): PixelCellBuffer } }).runtime.getCellBufferForDebug();

describe("PixelGridEffect.resize", () => {
  let imagesCreated = 0;
  let images: Array<{ width: number; height: number; onload: (() => void) | null }> = [];

  beforeEach(() => {
    imagesCreated = 0;
    images = [];
    vi.stubGlobal("Image", class {
      width = 0;
      height = 0;
      src = "";
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        imagesCreated++;
        images.push(this);
      }
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: () => {},
      drawImage: () => {},
      fillText: () => {},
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

  it.each([
    ["grows", 300, 160],
    ["shrinks", 120, 60],
    ["changes only its row count", 200, 180]
  ])("keeps size, color and breathing phase of surviving cells when it %s", (_name, width, height) => {
    const effect = new PixelGridEffect(engine, 200, 100, { ...base, organicNoise: { enabled: true, falloff: "none" } });
    for (let i = 0; i < 10; i++) effect.update(16);
    const before = bufferOf(effect);

    effect.resize(width, height);

    const after = bufferOf(effect);
    const [oldRows, newRows] = [10, height / 10];
    expect(after.count).toBe((width / 10) * newRows);
    expect(before.size.some((v) => v > 0)).toBe(true);
    for (let x = 0; x < Math.min(20, width / 10); x++) {
      for (let y = 0; y < Math.min(oldRows, newRows); y++) {
        const a = x * oldRows + y;
        const b = x * newRows + y;
        expect(after.size[b]).toBe(before.size[a]);
        expect(after.previousSize[b]).toBe(before.previousSize[a]);
        expect(after.baseColor[b]).toBe(before.baseColor[a]);
        expect(after.breathPhase[b]).toBe(before.breathPhase[a]);
        expect([after.x[b], after.y[b]]).toEqual([x * 10, y * 10]);
      }
    }
    expect(() => effect.update(16)).not.toThrow();
  });

  it("does not reload images and recenters masks that have no explicit center", () => {
    const effect = new PixelGridEffect(
      engine,
      200,
      100,
      { ...base, imageMask: { src: "a.png", scale: 1, sampleMode: "alpha" }, initialMask: "image" },
      { hover: false }
    );
    images[0].width = images[0].height = 20;
    images[0].onload?.();

    effect.resize(400, 200);
    effect.update(16);

    expect(imagesCreated).toBe(1);
    const buffer = bufferOf(effect);
    const at = (x: number, y: number) => buffer.targetSize[(x / 10) * 20 + y / 10];
    expect(at(200, 100)).toBeGreaterThan(0);
    expect(at(100, 50)).toBe(0);
  });

  it("keeps an explicit mask center where it was", () => {
    const effect = new PixelGridEffect(
      engine,
      200,
      100,
      { ...base, textMask: { text: "A", centerX: 50, centerY: 50 }, initialMask: "text" },
      { hover: false }
    );
    effect.resize(400, 200);
    effect.update(16);
    expect(bufferOf(effect).targetSize[5 * 20 + 5]).toBeGreaterThan(0);
  });

  it("keeps active ripples and the timeline step, also in the middle of a transition", () => {
    const effect = new PixelGridEffect(engine, 200, 100, {
      ...base,
      textMasks: [{ id: "a", text: "A" }, { id: "b", text: "B" }],
      maskTimeline: {
        enabled: true,
        autoplay: true,
        loop: false,
        steps: [
          { maskId: "a", holdMs: 100, transition: { mode: "morph", durationMs: 200 } },
          { maskId: "b", holdMs: 5000 }
        ]
      }
    });
    effect.triggerRipple(100, 50);
    for (let i = 0; i < 12; i++) effect.update(16); // 192 ms: inside the transition

    effect.resize(400, 200);
    expect(effect.getDebugSnapshot().activeRipples).toBe(1);
    effect.update(16);
    expect(bufferOf(effect).targetSize[20 * 20 + 10]).toBeGreaterThan(0);

    for (let i = 0; i < 15; i++) effect.update(16);
    expect(effect.getMaskTimelineState().stepIndex).toBe(1);
    effect.resize(200, 100);
    expect(effect.getMaskTimelineState()).toEqual({ playing: true, stepIndex: 1 });
  });

  it("scales cell sizes when the cell-count guard changes the effective gap", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const effect = new PixelGridEffect(engine, 200, 100, { ...base, organicNoise: { enabled: true, falloff: "none" } });
    for (let i = 0; i < 10; i++) effect.update(16);
    const before = bufferOf(effect);
    effect.resize(9000, 6000);
    const after = bufferOf(effect);
    expect(after.gap).toBeGreaterThan(before.gap);
    expect(after.size[0] / after.maxSize).toBeCloseTo(before.size[0] / before.maxSize, 5);
  });

  it("supports every post-effect across a resize", () => {
    const effect = new PixelGridEffect(engine, 200, 100, {
      ...base,
      effects: {
        paletteCycle: { enabled: true },
        shockwaveBurst: { enabled: true },
        scanLineReveal: { enabled: true, loop: false },
        gravityFallApart: { enabled: true }
      }
    });
    for (let i = 0; i < 5; i++) effect.update(16);
    effect.resize(320, 200);
    for (let i = 0; i < 5; i++) effect.update(16);
    const buffer = bufferOf(effect);
    expect(buffer.color.every((c) => base.colors.includes(buffer.colors.css[c]))).toBe(true);
    expect(buffer.targetSize.every(Number.isFinite)).toBe(true);
    expect(buffer.offsetY.every(Number.isFinite)).toBe(true);
  });
});
