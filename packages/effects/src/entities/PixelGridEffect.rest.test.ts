import type { IRenderer } from "@kinepix/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PixelGridEffect } from "./PixelGridEffect";
import type { PixelGridConfig } from "./pixel-grid/types";

const base: PixelGridConfig = { colors: ["#111111", "#222222"], gap: 10, expandEase: 0.2, breathSpeed: 1 };

const setup = (config: Partial<PixelGridConfig> = {}) => {
  const engine = { mouse: { x: 100, y: 50, inside: true, down: false } };
  const effect = new PixelGridEffect(engine, 200, 100, { ...base, ...config });
  const picture = (alpha = 1): string => {
    const drawn: unknown[] = [];
    const context = { fillStyle: "", globalAlpha: 1, fillRect: (...box: number[]) => drawn.push(context.fillStyle, context.globalAlpha, ...box) };
    effect.render({ getContext: () => context } as unknown as IRenderer, alpha);
    return drawn.join();
  };
  const run = (frames: number): void => { for (let i = 0; i < frames; i++) effect.update(16); };
  return { engine, effect, picture, run };
};

describe("PixelGridEffect.getRenderVersion", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is null while cells move, and a fixed number at rest", () => {
    const { effect, run } = setup();
    run(3);
    expect(effect.getRenderVersion()).toBeNull();
    run(300);
    const version = effect.getRenderVersion();
    expect(version).toEqual(expect.any(Number));
    run(20);
    expect(effect.getRenderVersion()).toBe(version);
  });

  it.each<[string, (grid: ReturnType<typeof setup>) => void]>([
    ["options", ({ effect }) => effect.setOptions({ ...base, colors: ["#ff0000"] })],
    ["size", ({ effect }) => effect.resize(300, 100)],
    ["drawer", ({ effect }) => effect.setDrawer({ draw: () => true })]
  ])("changes with the %s, before the next update", (_name, change) => {
    const grid = setup();
    grid.run(300);
    const version = grid.effect.getRenderVersion();
    change(grid);
    expect(grid.effect.getRenderVersion()).not.toBe(version);
  });

  it("changes when it moved and settled between two drawings", () => {
    const { effect, engine, run } = setup();
    run(300);
    const version = effect.getRenderVersion();
    engine.mouse.x = 20;
    run(300);
    expect(effect.getRenderVersion()).toEqual(expect.any(Number));
    expect(effect.getRenderVersion()).not.toBe(version);
  });

  it("is null while the grid tilts, and rests once it looks at the pointer", () => {
    const { effect, engine, run } = setup({ depth: { enabled: true, sway: 0 } });
    run(5);
    expect(effect.getRenderVersion()).toBeNull();
    run(1500);
    expect(effect.getRenderVersion()).toEqual(expect.any(Number));
    engine.mouse.x = 10;
    run(1);
    expect(effect.getRenderVersion()).toBeNull();
  });

  it("is null while the grid sways on its own", () => {
    const { effect, engine, run } = setup({ depth: { enabled: true, sway: 5 } });
    engine.mouse.inside = false;
    run(1500);
    expect(effect.getRenderVersion()).toBeNull();
  });

  it.each<[string, Partial<PixelGridConfig>]>([
    ["nothing else", {}],
    ["noise", { organicNoise: { enabled: true } }],
    ["breathing", { breathing: { enabled: true } }],
    ["a reactive hover", { hoverEffects: { mode: "reactive" } }],
    ["depth", { depth: { enabled: true, sway: 0 } }],
    ["every effect", {
      effects: {
        paletteCycle: { enabled: true }, dissolve: { enabled: true }, shockwaveBurst: { enabled: true }, waveWobble: { enabled: true },
        cursorSpotlight: { enabled: true }, chromaticBreathing: { enabled: true }, magneticTrail: { enabled: true },
        glitchRgbSplit: { enabled: true }, gravityFallApart: { enabled: true }, constellationConnect: { enabled: true }
      }
    }]
  ])("never keeps a version when the picture is another one, with %s", (_name, config) => {
    const { effect, engine, run, picture } = setup(config);
    let [version, seen] = [null as number | null, ""];
    for (let step = 0; step < 900; step++) {
      if (step === 300) Object.assign(engine.mouse, { x: 30, down: true });
      if (step === 310) engine.mouse.down = false;
      if (step === 450) effect.triggerRipple(50, 50);
      if (step === 600) engine.mouse.inside = false;
      run(1);
      const next = effect.getRenderVersion();
      const now = picture((step % 5) / 5);
      if (next !== null && next === version) expect(now, `step ${step}`).toBe(seen);
      [version, seen] = [next, now];
    }
  });
});
