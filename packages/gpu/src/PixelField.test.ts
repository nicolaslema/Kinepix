import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPixelField } from "./PixelField";
import type { Shape } from "./types";

const dots = (count = 10): Shape => ({
  build: vi.fn(({ count: n }) => ({ positions: new Float32Array(n * 4), colors: new Uint8Array(n * 4) })),
  motion: { tilt: [count, 0] }
});

/** Counts live objects, so leaks show up as a number other than zero. */
function fakeGl() {
  const live = { Buffer: 0, VertexArray: 0, Program: 0, Shader: 0 };
  const calls: string[] = [];
  const gl = new Proxy({} as Record<string, unknown>, {
    get(_target, name: string) {
      if (/^[A-Z_\d]+$/.test(name)) return name;
      return (...args: unknown[]) => {
        calls.push(name);
        const kind = /^(create|delete)(Buffer|VertexArray|Program|Shader)$/.exec(name);
        if (kind?.[1] === "create") {
          live[kind[2] as keyof typeof live]++;
          return {};
        }
        if (kind && args[0]) live[kind[2] as keyof typeof live]--;
        if (name === "getProgramParameter") return args[1] === "ACTIVE_UNIFORMS" ? 0 : true;
        return name === "getShaderParameter" ? true : undefined;
      };
    }
  });
  return { gl, live, calls };
}

describe("createPixelField", () => {
  let canvas: HTMLCanvasElement;
  let fake: ReturnType<typeof fakeGl>;
  let tick: FrameRequestCallback | null;

  beforeEach(() => {
    fake = fakeGl();
    canvas = document.createElement("canvas");
    Object.defineProperties(canvas, { clientWidth: { value: 200 }, clientHeight: { value: 100 } });
    canvas.getContext = vi.fn(() => fake.gl) as never;
    tick = null;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { tick = cb; return 1; });
    vi.stubGlobal("cancelAnimationFrame", () => { tick = null; });
    vi.spyOn(performance, "now").mockReturnValue(0);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("fails clearly without WebGL2, without shapes or with an incomplete shape", () => {
    expect(() => createPixelField({ canvas, shapes: [] })).toThrow("at least one shape");
    const broken: Shape = { build: () => ({ positions: new Float32Array(4), colors: new Uint8Array(4) }) };
    expect(() => createPixelField({ canvas, shapes: [broken], count: 5 })).toThrow("must return 5 points");
    expect(() => createPixelField({ canvas, shapes: [dots()], background: "red" })).toThrow("hexadecimal");
    canvas.getContext = () => null;
    expect(() => createPixelField({ canvas, shapes: [dots()] })).toThrow("needs WebGL2");
  });

  it("simulates and draws once per frame, and stops", () => {
    const field = createPixelField({ canvas, shapes: [dots(), dots()], count: 10 });
    expect(tick).toBeNull();
    field.start();
    fake.calls.length = 0;
    tick?.(16);
    expect(fake.calls.filter((c) => c === "drawArrays")).toHaveLength(2);
    expect(fake.calls.filter((c) => c === "bufferData")).toHaveLength(0);
    field.stop();
    expect(tick).toBeNull();
  });

  it("rebuilds shapes on resize only when the aspect changes", () => {
    const shape = dots();
    const field = createPixelField({ canvas, shapes: [shape], count: 10 });
    field.resize(400, 200);
    expect(shape.build).toHaveBeenCalledTimes(1);
    expect(canvas.width).toBe(400);
    field.resize(200, 200);
    expect(shape.build).toHaveBeenCalledTimes(2);
  });

  it("releases every GPU object, and can be destroyed twice", () => {
    const field = createPixelField({ canvas, shapes: [dots(), dots(), dots()], count: 10 });
    field.setShapes([dots(), dots()]);
    field.setCount(20);
    field.start();
    field.destroy();
    field.destroy();
    expect(fake.live).toEqual({ Buffer: 0, VertexArray: 0, Program: 0, Shader: 0 });
    field.start();
    expect(tick).toBeNull();
  });

  it("lowers the count after three slow windows, unless the count was chosen", () => {
    const run = (choose: boolean): number => {
      const onQualityChange = vi.fn();
      const field = createPixelField({ canvas, shapes: [dots()], count: 40_000, onQualityChange });
      if (choose) field.setCount(50_000);
      field.start();
      for (let i = 1; i <= 25; i++) tick?.(i * 100); // 10 fps
      field.destroy();
      expect(onQualityChange).toHaveBeenCalledTimes(choose ? 0 : 1);
      return field.getStats().count;
    };
    expect(run(false)).toBe(30_000);
    expect(run(true)).toBe(50_000);
  });
});
