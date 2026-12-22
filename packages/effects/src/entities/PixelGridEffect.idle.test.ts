import { afterEach, describe, expect, it, vi } from "vitest";
import { PixelGridEffect } from "./PixelGridEffect";
import { InfluenceManager } from "../influences/InfluenceManager";
import { PixelCellBuffer } from "./pixel-grid/internal/cell-buffer";
import { PixelGridConfig } from "./pixel-grid/types";

const base: PixelGridConfig = { colors: ["#111111", "#222222"], gap: 10, expandEase: 0.2, breathSpeed: 1 };
const setup = (config: Partial<PixelGridConfig> = {}) => {
  const engine = { mouse: { x: 100, y: 50, inside: true, down: false } };
  const effect = new PixelGridEffect(engine, 200, 100, { ...base, ...config });
  const compute = vi.spyOn(InfluenceManager.prototype, "apply");
  const run = (frames: number): number => {
    compute.mockClear();
    for (let i = 0; i < frames; i++) effect.update(16);
    return compute.mock.calls.length;
  };
  const buffer = (): PixelCellBuffer => (effect as unknown as { runtime: { getCellBufferForDebug(): PixelCellBuffer } }).runtime.getCellBufferForDebug();
  return { engine, effect, run, buffer };
};

describe("PixelGridEffect at rest", () => {
  afterEach(() => vi.restoreAllMocks());

  it("stops computing once cells settle, and starts again when the pointer moves", () => {
    const { engine, run, buffer } = setup();
    run(300);
    expect(run(20)).toBe(0);
    const lit = buffer().size[10 * 10 + 5];
    expect(lit).toBeGreaterThan(0);

    engine.mouse.x = 20;
    expect(run(1)).toBe(1);
    expect(buffer().size[10 * 10 + 5]).toBeLessThan(lit);
    run(300);
    expect(run(20)).toBe(0);
  });

  it("starts again with a ripple and with a resize", () => {
    const { effect, run } = setup();
    run(300);
    effect.triggerRipple(50, 50);
    expect(run(5)).toBe(5);
    run(800);
    expect(run(5)).toBe(0);
    effect.resize(300, 100);
    expect(run(1)).toBe(1);
  });

  it("starts again when the mask timeline changes step", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillText: () => {},
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }),
      measureText: () => ({ width: 60, actualBoundingBoxAscent: 30, actualBoundingBoxDescent: 10 })
    } as unknown as CanvasRenderingContext2D);
    const { run } = setup({
      textMasks: [{ id: "a", text: "A" }, { id: "b", text: "B" }],
      maskTimeline: { enabled: true, loop: false, steps: [{ maskId: "a", holdMs: 8000 }, { maskId: "b", holdMs: 1 }] }
    });
    run(300);
    expect(run(20)).toBe(0);
    expect(run(200)).toBeGreaterThan(0);
  });

  it.each<[string, Partial<PixelGridConfig>]>([
    ["noise", { organicNoise: { enabled: true } }],
    ["breathing over lit cells", { breathing: { enabled: true } }],
    ["a jittering reactive hover", { hoverEffects: { mode: "reactive" } }],
    ["a wobble over lit cells", { effects: { waveWobble: { enabled: true } } }],
    ["a scan line", { effects: { scanLineReveal: { enabled: true } } }]
  ])("keeps computing with %s", (_name, config) => {
    const { run } = setup(config);
    run(300);
    expect(run(20)).toBe(20);
  });

  it("rests with effects that have nothing to act on", () => {
    const { engine, run } = setup({
      breathing: { enabled: true },
      effects: { waveWobble: { enabled: true }, shockwaveBurst: { enabled: true }, magneticTrail: { enabled: true }, gravityFallApart: { enabled: true } }
    });
    run(50);
    engine.mouse.inside = false;
    engine.mouse.x = -1000;
    run(400);
    expect(run(20)).toBe(0);
  });
});
