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
        if (name === "isContextLost") return false;
        if (name === "getParameter") return [1, 64];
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
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.spyOn(performance, "now").mockReturnValue(0);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("fails clearly without WebGL2, without shapes or with an incomplete shape", () => {
    expect(() => createPixelField({ canvas, shapes: [] })).toThrow("at least one shape");
    const broken: Shape = { build: () => ({ positions: new Float32Array(4), colors: new Uint8Array(4) }) };
    expect(() => createPixelField({ canvas, shapes: [broken], count: 5 })).toThrow("must return 5 points");
    expect(() => createPixelField({ canvas, shapes: [dots()], background: "red" })).toThrow("hexadecimal");
    const unsupported = document.createElement("canvas");
    unsupported.getContext = () => null;
    expect(() => createPixelField({ canvas: unsupported, shapes: [dots()] })).toThrow("needs WebGL2");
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
    vi.runAllTimers();
    expect(shape.build).toHaveBeenCalledTimes(1);
    expect(canvas.width).toBe(400);
    field.resize(200, 200);
    vi.runAllTimers();
    expect(shape.build).toHaveBeenCalledTimes(2);
  });

  it("builds in turns, reuses known shapes and swaps when everything is ready", () => {
    let now = 0;
    vi.mocked(performance.now).mockImplementation(() => (now += 4));
    const kept = dots();
    const slow: Shape = {
      ...dots(),
      *buildSteps({ count }) {
        for (let i = 0; i < 6; i++) yield;
        return { positions: new Float32Array(count * 4), colors: new Uint8Array(count * 4) };
      }
    };
    const field = createPixelField({ canvas, shapes: [kept], count: 10 });
    fake.calls.length = 0;
    field.setShapes([kept, slow]);
    vi.advanceTimersToNextTimer();
    vi.advanceTimersToNextTimer();
    expect(fake.calls).not.toContain("bufferData");
    vi.runAllTimers();
    // Positions and colors of two shapes; state and seeds are left alone
    expect(fake.calls.filter((c) => c === "bufferData")).toHaveLength(4);
    expect(kept.build).toHaveBeenCalledTimes(1);
  });

  it("carries the pixels over to a new count", () => {
    const field = createPixelField({ canvas, shapes: [dots()], count: 10 });
    fake.calls.length = 0;
    field.setCount(20);
    vi.runAllTimers();
    expect(fake.calls).toContain("getBufferSubData");
    expect(field.getStats().count).toBe(20);
  });

  it("keeps the previous shape while a new one loads, and after it fails", async () => {
    const onError = vi.fn();
    const first = dots();
    let finish = (): void => {};
    const slow: Shape = { ...dots(), load: () => new Promise<void>((done) => { finish = done; }) };
    const broken: Shape = { ...dots(), load: () => Promise.reject(new Error("404")) };
    const field = createPixelField({ canvas, shapes: [first], count: 10, onError });

    field.setShapes([broken]);
    await Promise.resolve();
    await Promise.resolve();
    vi.runAllTimers();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "404" }));
    expect(broken.build).not.toHaveBeenCalled();

    field.setShapes([slow]);
    vi.runAllTimers();
    expect(slow.build).not.toHaveBeenCalled();
    finish();
    await Promise.resolve();
    await Promise.resolve();
    vi.runAllTimers();
    expect(slow.build).toHaveBeenCalledTimes(1);
  });

  it("reports a shape that fails to build and keeps going", () => {
    const onError = vi.fn();
    const field = createPixelField({ canvas, shapes: [dots()], count: 10, onError });
    field.setShapes([{ build: () => { throw new Error("bad shape"); } }]);
    vi.runAllTimers();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "bad shape" }));
    field.start();
    expect(() => tick?.(16)).not.toThrow();
  });

  it("with reduced motion draws one frame per change instead of a loop", () => {
    const field = createPixelField({ canvas, shapes: [dots(), dots()], count: 10, reducedMotion: "always" });
    const next = (): boolean => {
      const callback = tick;
      tick = null;
      callback?.(16);
      return callback !== null;
    };
    field.start();
    expect(next()).toBe(true);
    expect(next()).toBe(false);
    field.setProgress(1);
    expect(next()).toBe(true);
    expect(next()).toBe(false);
  });

  it("pauses while the page is hidden or the canvas is out of view", () => {
    let notify = (_visible: boolean): void => {};
    const disconnect = vi.fn();
    vi.stubGlobal("IntersectionObserver", class {
      constructor(cb: (entries: unknown[]) => void) { notify = (isIntersecting) => cb([{ isIntersecting }]); }
      observe(): void {}
      disconnect = disconnect;
    });
    const field = createPixelField({ canvas, shapes: [dots()], count: 10 });
    notify(true);
    expect(tick).toBeNull(); // being visible does not start it
    field.start();
    notify(false);
    expect(tick).toBeNull();
    notify(true);
    expect(tick).not.toBeNull();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(tick).toBeNull();
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(tick).not.toBeNull();
    field.destroy();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it("recreates everything when the context comes back", () => {
    const field = createPixelField({ canvas, shapes: [dots(), dots()], count: 10 });
    field.start();
    const lost = new Event("webglcontextlost", { cancelable: true });
    canvas.dispatchEvent(lost);
    expect(lost.defaultPrevented).toBe(true);
    expect(tick).toBeNull();
    fake.calls.length = 0;
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    expect(fake.calls.filter((c) => c === "createProgram")).toHaveLength(2);
    expect(fake.calls.filter((c) => c === "bufferData")).toHaveLength(7);
    expect(tick).not.toBeNull();
  });

  it("warns once when a shape needs bigger pixels than the device can draw", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const big: Shape = {
      build: ({ count }) => ({ positions: new Float32Array(count * 4).fill(2), colors: new Uint8Array(count * 4) })
    };
    const field = createPixelField({ canvas, shapes: [big], count: 10 });
    field.resize(400, 200);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("64 px at most");
  });

  it("releases GPU objects and listeners, and can be destroyed twice", () => {
    let listeners = 0;
    for (const target of [canvas, document]) {
      const { addEventListener, removeEventListener } = target;
      vi.spyOn(target, "addEventListener").mockImplementation(function (this: EventTarget, ...args: unknown[]) {
        listeners++;
        (addEventListener as (...a: unknown[]) => void).apply(target, args);
      });
      vi.spyOn(target, "removeEventListener").mockImplementation(function (this: EventTarget, ...args: unknown[]) {
        listeners--;
        (removeEventListener as (...a: unknown[]) => void).apply(target, args);
      });
    }
    const field = createPixelField({ canvas, shapes: [dots(), dots(), dots()], count: 10 });
    expect(() => createPixelField({ canvas, shapes: [dots()] })).toThrow("already has a PixelField");
    field.setShapes([dots(), dots()]);
    field.setCount(20);
    vi.runAllTimers();
    field.start();
    field.destroy();
    field.destroy();
    expect(fake.live).toEqual({ Buffer: 0, VertexArray: 0, Program: 0, Shader: 0 });
    expect(listeners).toBe(0);
    field.start();
    expect(tick).toBeNull();
  });

  it("stays sharp when the window moves to a screen with another density", () => {
    const listeners = new Set<() => void>();
    vi.stubGlobal("devicePixelRatio", 1);
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      addEventListener: (_type: string, change: () => void) => query.includes("resolution") && listeners.add(change),
      removeEventListener: (_type: string, change: () => void) => listeners.delete(change)
    }));
    const field = createPixelField({ canvas, shapes: [dots()], count: 10 });
    expect(canvas.width).toBe(200);
    for (const [ratio, width] of [[2, 400], [1.5, 300]]) {
      vi.stubGlobal("devicePixelRatio", ratio);
      for (const change of [...listeners]) change();
      expect(canvas.width).toBe(width);
    }
    field.destroy();
    expect(listeners.size).toBe(0);
  });
});
