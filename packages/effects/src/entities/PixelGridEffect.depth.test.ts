import { afterEach, describe, expect, it, vi } from "vitest";
import { IRenderer } from "@kinepix/core";
import { PixelGridEffect } from "./PixelGridEffect";
import { PixelCellBuffer } from "./pixel-grid/internal/cell-buffer";
import { DepthOptions, PixelGridConfig } from "./pixel-grid/types";

const base: PixelGridConfig = { colors: ["#111111", "#222222"], gap: 10, expandEase: 1, breathSpeed: 1 };
const setup = (depth: DepthOptions | undefined, config: Partial<PixelGridConfig> = {}) => {
  const engine = { mouse: { x: 300, y: 40, inside: true, down: false }, getSize: () => ({ width: 400, height: 200 }) };
  const effect = new PixelGridEffect(engine, 400, 200, { ...base, ...config, depth });
  const grid = () => (effect as unknown as { runtime: { getCellBufferForDebug(): PixelCellBuffer } }).runtime.getCellBufferForDebug();
  const draw = () => {
    const cells: number[][] = [];
    const context = { fillStyle: "", globalAlpha: 1, fillRect: (x: number, y: number, size: number) => cells.push([x + size / 2, y + size / 2, size]) };
    effect.render({ getContext: () => context } as unknown as IRenderer, 1);
    return cells;
  };
  return { engine, effect, grid, draw };
};
const run = (effect: PixelGridEffect, frames: number): void => {
  for (let i = 0; i < frames; i++) effect.update(16);
};

describe("PixelGridEffect with depth", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("still lights the cells right under the pointer", () => {
    const { effect, draw } = setup({ enabled: true, tilt: 30, perspective: 0.8, relief: 0 }, { hoverEffects: { radius: 40 } });
    run(effect, 200);
    const cells = draw();
    const weight = cells.reduce((sum, [, , size]) => sum + size, 0);
    const center = [0, 1].map((axis) => cells.reduce((sum, cell) => sum + cell[axis] * cell[2], 0) / weight);
    // Half a cell of difference is the same as without depth: distances are measured to its corner
    expect(Math.hypot(center[0] - 300, center[1] - 40)).toBeLessThan(8);
  });

  it("covers the whole canvas while tilted", () => {
    const { engine, effect, draw } = setup({ enabled: true, tilt: 30 }, { organicNoise: { enabled: true, falloff: "none", strength: 20 } });
    Object.assign(engine.mouse, { x: 400, y: 0 });
    run(effect, 200);
    const cells = draw();
    for (const [x, y] of [[2, 2], [398, 2], [2, 198], [398, 198]]) {
      expect(Math.min(...cells.map(([cx, cy]) => Math.hypot(cx - x, cy - y)))).toBeLessThan(15);
    }
  });

  it("does not move the masks, and keeps the cells when it is turned on and off", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillText() {}, measureText: () => ({ width: 60, actualBoundingBoxAscent: 40, actualBoundingBoxDescent: 0 }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) })
    } as unknown as CanvasRenderingContext2D);
    const config: Partial<PixelGridConfig> = { textMask: { text: "A", centerX: 100, centerY: 60 }, initialMask: "text" };
    const { engine, effect, grid, draw } = setup(undefined, config);
    engine.mouse.inside = false;
    run(effect, 60);
    const flat = draw();
    const count = grid().count;
    const colors = Array.from(grid().baseColor);

    effect.setOptions({ ...base, ...config, depth: { enabled: true, relief: 0, sway: 0 } });
    expect(grid().count).toBeGreaterThan(count);
    run(effect, 1);
    const deep = draw().filter(([, , size]) => size > 0.75);
    expect(deep.length).toBe(flat.length);
    deep.forEach((cell, i) => cell.forEach((value, k) => expect(value).toBeCloseTo(flat[i][k], 3)));

    effect.setOptions({ ...base, ...config });
    expect(Array.from(grid().baseColor)).toEqual(colors);
    vi.restoreAllMocks();
  });

  it("raises the big cells", () => {
    const { effect, draw } = setup({ enabled: true, tilt: 0, sway: 0, relief: 100 }, { hoverEffects: { radius: 60 } });
    run(effect, 60);
    expect(Math.max(...draw().map(([, , size]) => size))).toBeGreaterThan(10);
  });

  it("does not tilt with reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { effect, draw } = setup({ enabled: true, relief: 0 }, { organicNoise: { enabled: true, falloff: "none", strength: 9, speed: 0 } });
    run(effect, 1);
    const before = draw();
    run(effect, 100);
    draw().forEach((cell, i) => cell.forEach((value, k) => expect(value).toBeCloseTo(before[i][k], 3)));
  });
});
