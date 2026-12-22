import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PixelGridEffect } from "../../PixelGridEffect";
import { PixelCellBuffer } from "./cell-buffer";
import { TravelTransition } from "./travel";
import { MaskTimelineStepOptions, PixelGridConfig } from "../types";

/** The text gives the size of its mask, as "20x60". */
const box = (id: string, size: string, x: number, y: number) => ({ id, text: size, centerX: x, centerY: y, blurRadius: 0, strength: 3 });
const DURATION = 600;
const HOLD = 400;
const STEP = 1000 / 60;

describe("travel transition", () => {
  beforeEach(() => {
    const context = {
      font: "",
      fillText() {},
      measureText: (text: string) => {
        const [width, height] = text.split("x").map(Number);
        return { width, actualBoundingBoxAscent: height, actualBoundingBoxDescent: 0 };
      },
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) })
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
  });
  afterEach(() => vi.restoreAllMocks());

  const travelStep = (maskId: string): MaskTimelineStepOptions => ({ maskId, holdMs: HOLD, transition: { mode: "travel", durationMs: DURATION } });
  const setup = (extra: Partial<PixelGridConfig> = {}, sizes = ["60x60", "60x60"], mouse = {}) => {
    const config: PixelGridConfig = {
      colors: ["#111111", "#222222", "#333333", "#444444"], gap: 10, expandEase: 0.5, breathSpeed: 1,
      textMasks: [box("a", sizes[0], 50, 100), box("b", sizes[1], 350, 100)],
      maskTimeline: { enabled: true, loop: false, steps: [travelStep("a"), { maskId: "b", holdMs: 99999 }] },
      ...extra
    };
    const engine = { mouse: { x: -99, y: -99, inside: false, down: false, ...mouse } };
    const effect = new PixelGridEffect(engine, 400, 200, config, { hover: true, ripple: false });
    type Runtime = { getCellBufferForDebug(): PixelCellBuffer; getTravelForDebug(): TravelTransition | null };
    const { runtime } = effect as unknown as { runtime: Runtime };
    return {
      config, engine, effect,
      grid: () => runtime.getCellBufferForDebug(),
      travel: () => runtime.getTravelForDebug(),
      run: (ms: number) => { for (let t = 0; t < ms - 1e-6; t += STEP) effect.update(STEP); },
      untilTravel() {
        for (let i = 0; i < 200 && !runtime.getTravelForDebug(); i++) effect.update(STEP);
        expect(runtime.getTravelForDebug()).not.toBeNull();
      }
    };
  };
  const litIn = (buffer: PixelCellBuffer, from: number, to: number) =>
    Array.from(buffer.size.keys()).filter((i) => buffer.x[i] >= from && buffer.x[i] < to && buffer.size[i] > 0.8);
  const flying = (travel: TravelTransition | null) =>
    travel ? Array.from(travel.travelers.size.keys()).filter((k) => travel.travelers.size[k] > 0) : [];

  it("empties the first shape, crosses the grid and fills the second one", () => {
    const { effect, grid, travel, run, untilTravel } = setup();
    untilTravel();
    const before = litIn(grid(), 0, 120).length;
    expect(before).toBeGreaterThan(30);
    run(DURATION / 2);
    const middle = flying(travel()).map((k) => travel()!.travelers.x[k]);
    expect(middle.some((x) => x > 130 && x < 270)).toBe(true);
    expect(litIn(grid(), 0, 120).length).toBeLessThan(before);
    // No cell of the grid is moved or lit on the way
    expect(litIn(grid(), 130, 270)).toEqual([]);
    run(DURATION / 2 + STEP);
    expect(travel()).toBeNull();
    expect(effect.getMaskTimelineState().stepIndex).toBe(1);
    expect(litIn(grid(), 0, 120)).toEqual([]);
    expect(litIn(grid(), 280, 400).length).toBe(before);
  });

  it("keeps the same pixels: colors and breathing phases arrive with them", () => {
    const { grid, travel, run, untilTravel } = setup();
    untilTravel();
    const cells = litIn(grid(), 0, 120);
    const read = (list: number[]) => list.map((i) => `${grid().baseColor[i]} ${grid().breathPhase[i]}`).sort();
    const before = read(cells);
    expect(travel()!.travelers.count).toBe(cells.length);
    run(DURATION + STEP);
    expect(read(litIn(grid(), 280, 400))).toEqual(before);
  });

  it("neither starts nor ends with a jump in size", () => {
    const { effect, grid, travel, untilTravel } = setup();
    untilTravel();
    const area = () => {
      const { size, x, y, count } = grid();
      const total = size.reduce((sum, value) => sum + value * value, 0);
      const rows = 20;
      return flying(travel()).reduce((sum, k) => {
        const { travelers } = travel()!;
        const cell = Math.round(travelers.x[k] / 10) * rows + Math.round(travelers.y[k] / 10);
        // On the step it lands, a pixel is drawn exactly over the cell it lights
        const landed = cell < count && size[cell] > 0 && Math.hypot(x[cell] - travelers.x[k], y[cell] - travelers.y[k]) < 0.01;
        return landed ? sum : sum + travelers.size[k] ** 2;
      }, total);
    };
    let previous = area();
    const start = previous;
    for (let t = 0; t < DURATION + 200; t += STEP) {
      effect.update(STEP);
      const now = area();
      expect(Math.abs(now - previous) / start).toBeLessThan(0.12);
      previous = now;
    }
    expect(previous / start).toBeCloseTo(1, 1);
  });

  it.each([["60x20", "60x80"], ["60x80", "60x20"], ["60x60", "0x0"], ["0x0", "60x60"]])("goes from %s to %s", (a, b) => {
    const { grid, run, untilTravel } = setup({}, [a, b]);
    untilTravel();
    run(DURATION + 400);
    const finished = setup({ maskTimeline: { enabled: true, steps: [{ maskId: "b", holdMs: 99999 }] } }, [a, b]);
    finished.run(3000);
    expect(litIn(grid(), 0, 400)).toEqual(litIn(finished.grid(), 0, 400));
  });

  it("travels to and from steps with two masks", () => {
    const { grid, run, untilTravel } = setup({
      textMasks: [box("a", "60x60", 50, 100)],
      imageMasks: [],
      maskTimeline: {
        enabled: true, loop: false,
        steps: [travelStep("a"), { masks: [{ maskId: "a", mask: "text" }], holdMs: 99999 }]
      }
    });
    untilTravel();
    run(DURATION + 200);
    expect(litIn(grid(), 0, 120).length).toBeGreaterThan(30);
  });

  it("interpolates from the previous position when drawing", () => {
    const { effect, travel, run, untilTravel } = setup();
    untilTravel();
    run(DURATION / 2);
    const k = flying(travel())[0];
    const { travelers } = travel()!;
    const before = travelers.x[k] + travelers.offsetX[k];
    effect.update(STEP);
    expect(travelers.x[k] + travelers.previousOffsetX[k]).toBeCloseTo(before, 3);
  });

  it("reacts to the pointer in the air", () => {
    const hoverEffects = { mode: "reactive" as const, radius: 400, displace: 20, jitter: 0, deactivate: 0 };
    const { travel, run, untilTravel } = setup({ hoverEffects }, undefined, { x: 200, y: 100, inside: true });
    untilTravel();
    run(DURATION / 2);
    const { travelers } = travel()!;
    expect(flying(travel()).some((k) => Math.hypot(travelers.offsetX[k], travelers.offsetY[k]) > 3)).toBe(true);
  });

  it("goes on after a resize and after a change of options, at the same moment", () => {
    const { effect, config, travel, run, untilTravel, grid } = setup();
    untilTravel();
    run(DURATION / 2);
    effect.resize(500, 220);
    effect.setOptions({ ...config, gap: 8 });
    effect.setOptions({ ...config, gap: 8, maskTimeline: { ...config.maskTimeline, loop: true } });
    effect.update(STEP);
    expect(flying(travel()).length).toBeGreaterThan(10);
    run(DURATION / 2 + STEP);
    expect(travel()).toBeNull();
    expect(litIn(grid(), 280, 400).length).toBeGreaterThan(30);
  });

  it("works with every effect at once", () => {
    const names = ["paletteCycle", "dissolve", "shockwaveBurst", "waveWobble", "cursorSpotlight", "chromaticBreathing", "scanLineReveal", "magneticTrail", "glitchRgbSplit", "gravityFallApart", "constellationConnect"];
    const { travel, grid, run, untilTravel } = setup({
      breathing: { enabled: true }, organicNoise: { enabled: true, falloff: "none" },
      effects: Object.fromEntries(names.map((name) => [name, { enabled: true }]))
    }, undefined, { x: 200, y: 100, inside: true });
    untilTravel();
    for (let t = 0; t < DURATION + 100; t += STEP) {
      run(STEP);
      for (const buffer of [grid(), travel()?.travelers]) {
        if (!buffer) continue;
        for (const field of ["x", "y", "size", "offsetX", "offsetY", "previousOffsetX", "opacity"] as const) expect(buffer[field].every(Number.isFinite)).toBe(true);
      }
    }
  });

  it("does not make the cells that pixels leave fall with gravityFallApart", () => {
    const { grid, run, untilTravel } = setup({ effects: { gravityFallApart: { enabled: true } } });
    untilTravel();
    run(DURATION / 2);
    expect(grid().offsetY.every((value) => value === 0)).toBe(true);
  });

  it("does not depend on Math.random, and fades instead with reduced motion", () => {
    const random = vi.spyOn(Math, "random");
    const { run, untilTravel } = setup();
    random.mockClear();
    untilTravel();
    run(DURATION);
    expect(random).not.toHaveBeenCalled();

    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const reduced = setup();
    reduced.run(HOLD + DURATION / 2);
    expect(reduced.travel()).toBeNull();
    vi.unstubAllGlobals();
  });

  it("prepares the travel before its time, and again if a mask changes meanwhile", () => {
    const { effect, config, grid, run, untilTravel } = setup();
    run(HOLD - 60); // already preparing
    effect.setOptions({ ...config, textMasks: [box("a", "60x60", 50, 100), box("b", "60x60", 250, 100)] });
    untilTravel();
    run(DURATION + STEP);
    expect(litIn(grid(), 210, 290).length).toBeGreaterThan(40);
    expect(litIn(grid(), 320, 400)).toEqual([]);
  });
});
