import type { IRenderer } from "@kinepix/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineEffect, type CustomEffectParts, type GridCells } from "./custom-effect";
import { PixelGridEffect, type PixelGridEffectEvents } from "./PixelGridEffect";
import type { PixelGridConfig } from "./pixel-grid/types";

const base: PixelGridConfig = { colors: ["#111111"], gap: 10, expandEase: 1, breathSpeed: 1 };
const setup = (config: Partial<PixelGridConfig>, events?: PixelGridEffectEvents) => {
  const engine = { mouse: { x: 5, y: 5, inside: false, down: false } };
  const grid = new PixelGridEffect(engine, 100, 50, { ...base, ...config }, { hover: false, ripple: false }, events);
  const run = (frames = 1): void => { for (let i = 0; i < frames; i++) grid.update(16); };
  const draw = (): unknown[][] => {
    const drawn: unknown[][] = [];
    const context = { fillStyle: "", globalAlpha: 1, fillRect: (...box: number[]) => drawn.push([context.fillStyle, context.globalAlpha, ...box]) };
    grid.render({ getContext: () => context } as unknown as IRenderer);
    return drawn;
  };
  return { engine, grid, run, draw, set: (next: Partial<PixelGridConfig>) => grid.setOptions({ ...base, ...next }) };
};

/** Lights the first cell. */
const dot = defineEffect({
  name: "dot",
  defaults: { size: 6, color: "#ff0000" },
  create: ({ options }) => ({
    apply(cells) {
      cells.targetSize[0] = options.size;
      cells.opacity[0] = 0.5;
      cells.offsetX[0] = 1;
      cells.setColor(0, options.color);
    },
    isIdle: () => true
  })
});

describe("custom effects", () => {
  afterEach(() => vi.restoreAllMocks());

  it("change size, position, opacity and color of the cells, and leave no trace when removed", () => {
    const { run, draw, set } = setup({ customEffects: [dot()] });
    run(2);
    expect(draw()).toEqual([["#ff0000", 0.5, 3, 2, 6, 6]]);
    set({});
    run(2);
    expect(draw()).toEqual([]);
  });

  it("keep their state when their options change, and go back to the defaults", () => {
    const create = vi.fn(({ options }: { options: { size: number } }): CustomEffectParts => {
      let frames = 0;
      return { apply(cells) { cells.targetSize[frames++] = options.size; } };
    });
    const walk = defineEffect({ name: "walk", defaults: { size: 4 }, create });
    const { run, draw, set } = setup({ customEffects: [walk({ size: 8 })] });
    run();
    set({ customEffects: [walk({ size: 8 })] });
    run();
    expect(draw()).toEqual([["#111111", 1, 1, 11, 8, 8]]);
    set({ customEffects: [walk()] });
    run();
    expect(draw()).toEqual([["#111111", 1, 3, 23, 4, 4]]);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("run after the ones of the library, in the order of the list", () => {
    const order: string[] = [];
    const named = (name: string) => defineEffect({ name, defaults: {}, create: () => ({ apply(cells) { order.push(`${name}:${cells.opacity[0].toFixed(2)}`); cells.opacity[0] = 0.5; } }) })();
    const { run, engine } = setup({ effects: { cursorSpotlight: { enabled: true } }, customEffects: [named("a"), named("b")] });
    Object.assign(engine.mouse, { x: 5000, inside: true }); // the spotlight darkens what is far
    run();
    expect(order).toEqual(["a:0.12", "b:0.50"]);
  });

  it("get the grid, the pointer and the time", () => {
    const seen: Array<Partial<GridCells>> = [];
    const update = vi.fn();
    let pointer = { x: 0, y: 0, inside: false };
    const watch = defineEffect({ name: "watch", defaults: {}, create: (context) => {
      pointer = context.pointer;
      return { update, apply: ({ count, columns, rows, gap, x, y }) => void seen.push({ count, columns, rows, gap, x: [x[7]], y: [y[7]] }) };
    } });
    const { run, engine } = setup({ customEffects: [watch()] });
    Object.assign(engine.mouse, { x: 42, inside: true });
    run();
    expect(seen).toEqual([{ count: 50, columns: 10, rows: 5, gap: 10, x: [10], y: [20] }]);
    expect(pointer).toMatchObject({ x: 42, inside: true });
    expect(update).toHaveBeenCalledWith(16);
  });

  it("tell which cell was each one before a resize", () => {
    const resize = vi.fn();
    const keep = defineEffect({ name: "keep", defaults: {}, create: () => ({ apply() {}, resize }) });
    const { grid } = setup({ customEffects: [keep()] });
    grid.resize(200, 50);
    const [cells, previous] = resize.mock.calls[0];
    expect(cells).toMatchObject({ count: 100, columns: 20, rows: 5 });
    expect([previous[7], previous[60]]).toEqual([7, -1]);
  });

  it("let the grid rest only if they say so", () => {
    const { run, grid, set } = setup({ customEffects: [dot()] });
    run(5);
    expect(grid.getRenderVersion()).toEqual(expect.any(Number));
    set({ customEffects: [defineEffect({ name: "busy", defaults: {}, create: () => ({ apply() {} }) })()] });
    run(5);
    expect(grid.getRenderVersion()).toBeNull();
  });

  it("are turned off when they fail, without stopping the grid, and get another chance when they change", () => {
    const onEffectError = vi.fn();
    const fragile = defineEffect({ name: "fragile", defaults: { broken: true }, create: ({ options }) => ({
      apply(cells) {
        if (options.broken) throw new Error("oops");
        cells.targetSize[1] = 5;
      }
    }) });
    const { run, draw, set } = setup({ customEffects: [fragile(), dot()] }, { onEffectError });
    run(3);
    expect(onEffectError.mock.calls).toEqual([[{ name: "fragile", error: new Error("oops") }]]);
    expect(draw()).toHaveLength(1);
    set({ customEffects: [fragile({ broken: false }), dot()] });
    run(2);
    expect(draw()).toHaveLength(2);
  });

  it("report failures in the console when nobody listens, also while they are created", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { run } = setup({ customEffects: [defineEffect({ name: "stillborn", defaults: {}, create: () => { throw new Error("no"); } })()] });
    run(3);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toContain('"stillborn"');
  });

  it("explain a color that does not exist", () => {
    vi.stubGlobal("CSS", { supports: (_property: string, color: string) => color !== "nope" });
    const onEffectError = vi.fn();
    const { run } = setup({ customEffects: [dot({ color: "nope" })] }, { onEffectError });
    run();
    expect(onEffectError.mock.calls[0][0].error.message).toContain('"nope" is not a CSS color');
    vi.unstubAllGlobals();
  });

  it("warn about two with the same name, and about what is not an effect", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { run, draw } = setup({ customEffects: [dot(), dot({ size: 9 }), { name: "x" } as never] });
    run(2);
    expect(draw()).toEqual([["#ff0000", 0.5, 3, 2, 6, 6]]);
    expect(warn.mock.calls.map(([text]) => text)).toEqual([expect.stringContaining('"dot" is repeated'), expect.stringContaining("customEffects[2]")]);
  });

  it("need a name and a create function", () => {
    expect(() => defineEffect({ name: "", defaults: {}, create: () => ({ apply() {} }) })).toThrow("name");
    expect(() => defineEffect({ name: "a", defaults: {}, create: undefined as never })).toThrow("create");
  });
});
