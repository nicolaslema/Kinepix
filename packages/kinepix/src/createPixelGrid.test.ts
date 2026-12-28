import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Engine } from "@kinepix/core";
import { PixelGridEffect } from "@kinepix/effects";
import { createPixelGrid, defineEffect, type PixelGridInstance, type PixelGridOptions, type PixelGridProgress } from "./index";

let observers: Array<{ kind: string; notify: (entries: unknown[]) => void; disconnected: boolean }>;
let media: Map<string, { matches: boolean; listeners: Set<() => void> }>;
let grids: PixelGridInstance[];
let canvas: HTMLCanvasElement;
const size = { width: 300, height: 200 };

const create = (...args: Parameters<typeof createPixelGrid>): PixelGridInstance => {
  const grid = createPixelGrid(...args);
  grids.push(grid);
  return grid;
};
const fire = (type: string, x: number, y: number): void => {
  window.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y }), { pointerType: "mouse" }));
};
const setMedia = (query: string, matches: boolean): void => {
  const entry = media.get(query);
  if (!entry) throw new Error(`Nobody asked for ${query}`);
  entry.matches = matches;
  for (const listener of [...entry.listeners]) listener();
};

beforeEach(() => {
  observers = [];
  media = new Map();
  grids = [];
  const observer = (kind: string) => class {
    private readonly state: (typeof observers)[number];
    constructor(notify: (entries: unknown[]) => void) {
      this.state = { kind, notify, disconnected: false };
      observers.push(this.state);
    }
    observe(): void {}
    disconnect(): void { this.state.disconnected = true; }
  };
  vi.stubGlobal("ResizeObserver", observer("resize"));
  vi.stubGlobal("IntersectionObserver", observer("intersection"));
  vi.stubGlobal("matchMedia", (query: string) => {
    const entry = media.get(query) ?? { matches: false, listeners: new Set() };
    media.set(query, entry);
    return {
      get matches() { return entry.matches; },
      addEventListener: (_type: string, listener: () => void) => entry.listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => entry.listeners.delete(listener)
    };
  });
  Object.assign(size, { width: 300, height: 200 });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => size.height);
  vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ left: 10, top: 20, ...size }) as DOMRect);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    save() {}, restore() {}, setTransform() {}, scale() {}, transform() {}, clearRect() {}, fillRect() {}, fillText() {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }),
    measureText: () => ({ width: 60, actualBoundingBoxAscent: 30, actualBoundingBoxDescent: 10 })
  } as unknown as CanvasRenderingContext2D);
  canvas = document.body.appendChild(document.createElement("canvas"));
});

afterEach(() => {
  for (const grid of grids) grid.destroy();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("createPixelGrid", () => {
  it("runs on a canvas with nothing else, and follows its size", () => {
    const grid = create(canvas);
    expect(grid.engine.isRunning()).toBe(true);
    expect(grid.engine.getSize()).toEqual({ width: 300, height: 200 });
    Object.assign(size, { width: 350, height: 70 });
    observers.find(({ kind }) => kind === "resize")?.notify([]);
    expect(grid.engine.getSize()).toEqual({ width: 350, height: 70 });
    expect(grid.getStats().cells).toBe(50 * 10);
  });

  it("adds its own canvas behind the content of any other element, and takes it out", () => {
    const card = document.body.appendChild(document.createElement("div"));
    card.innerHTML = "<button>Buy</button>";
    card.style.isolation = "auto";
    const grid = create(card, { text: "HI" });
    const added = card.firstElementChild as HTMLCanvasElement;
    expect([added.tagName, added.style.zIndex, added.style.pointerEvents, added.getAttribute("aria-label")]).toEqual(["CANVAS", "-1", "none", "HI"]);
    expect([card.style.position, card.style.isolation]).toEqual(["relative", "isolate"]);
    grid.destroy();
    expect(card.innerHTML).toBe("<button>Buy</button>");
    expect([card.style.position, card.style.isolation]).toEqual(["", "auto"]);
  });

  it("does not move a container that is already positioned", () => {
    const card = document.body.appendChild(document.createElement("div"));
    card.style.position = "absolute";
    create(card).destroy();
    expect(card.style.position).toBe("absolute");
  });

  it("replaces every option with setOptions, on the same grid, and only if something changed", () => {
    const setOptions = vi.spyOn(PixelGridEffect.prototype, "setOptions");
    const grid = create(canvas, { gap: 10, noise: true, ripple: { speed: 0.4 } });
    grid.setOptions({ gap: 10, noise: true, ripple: { speed: 0.4 } });
    expect(setOptions).not.toHaveBeenCalled();
    grid.setOptions({ gap: 20 });
    expect(setOptions).toHaveBeenCalledTimes(1);
    expect(setOptions.mock.calls[0][0].organicNoise).toBeUndefined();
    expect(grid.getStats().cells).toBe(15 * 10);
  });

  it("follows the pointer and sends ripples, until it is told not to", () => {
    const onRipple = vi.fn();
    const grid = create(canvas, { onRipple });
    const pointer = () => grid.engine.getInput().getMouse();
    fire("pointermove", 60, 70);
    expect(pointer()).toMatchObject({ x: 50, y: 50, inside: true });
    fire("click", 110, 70);
    expect(onRipple.mock.calls).toEqual([[[100, 50]]]);
    grid.setOptions({ pointer: false, ripple: { trigger: "none" }, onRipple });
    expect(pointer().inside).toBe(false);
    fire("pointermove", 60, 70);
    fire("click", 110, 70);
    expect(pointer().inside).toBe(false);
    expect(onRipple).toHaveBeenCalledTimes(1);
  });

  it("follows the color scheme and the reduced motion of the system", () => {
    const setOptions = vi.spyOn(PixelGridEffect.prototype, "setOptions");
    create(canvas, { theme: "system" });
    setMedia("(prefers-color-scheme: dark)", true);
    expect(setOptions.mock.calls[0][0].canvasBackground).toBe("#0b1220");
    setMedia("(prefers-reduced-motion: reduce)", true);
    expect(setOptions).toHaveBeenCalledTimes(2);
  });

  it("runs effects of its own, and reports the ones that fail", () => {
    const onError = vi.fn();
    const broken = defineEffect({ name: "broken", defaults: {}, create: () => ({ apply() { throw new Error("oops"); } }) });
    const lit = defineEffect({ name: "lit", defaults: { cells: 3 }, create: ({ options }) => ({ apply: ({ targetSize }) => void targetSize.fill(5, 0, options.cells) }) });
    const grid = create(canvas, { hover: false, effects: [broken(), lit()], onError });
    grid.effect.update(16);
    expect(grid.getStats().active).toBe(3);
    grid.setOptions({ hover: false, effects: [broken(), lit({ cells: 8 })], onError });
    grid.effect.update(16);
    expect(grid.getStats().active).toBe(8);
    expect(onError.mock.calls).toEqual([[new Error('Effect "broken": oops')]]);
  });

  it("applies a new limit of pixel density and another drawing", () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const grid = create(canvas);
    const setDrawer = vi.spyOn(grid.effect, "setDrawer");
    expect(canvas.width).toBe(600);
    grid.setOptions({ maxPixelRatio: 1, drawing: "canvas2d" });
    expect(canvas.width).toBe(300);
    expect(setDrawer).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("leaves nothing behind when it is destroyed, also twice", () => {
    const [added, removed] = [vi.spyOn(window, "addEventListener"), vi.spyOn(window, "removeEventListener")];
    const destroy = vi.spyOn(Engine.prototype, "destroy");
    const grid = create(canvas, { scrollRipples: true, appear: true });
    grid.destroy();
    grid.destroy();
    grid.setOptions({ gap: 30 });
    grid.start();
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(grid.engine.isRunning()).toBe(false);
    expect(removed.mock.calls.length).toBe(added.mock.calls.length);
    expect(observers.every(({ disconnected }) => disconnected)).toBe(true);
    expect([...media.values()].every(({ listeners }) => listeners.size === 0)).toBe(true);
    expect(canvas.style.opacity).toBe("");
  });

  it("explains a missing target, and cleans up when it cannot start", () => {
    expect(() => createPixelGrid(null as unknown as HTMLElement)).toThrow("needs a canvas or another element");
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const card = document.body.appendChild(document.createElement("div"));
    expect(() => createPixelGrid(card)).toThrow("Canvas 2D is not available");
    expect(card.childElementCount).toBe(0);
  });

  it("goes to a step of the sequence, and tells when it arrives", () => {
    const onStep = vi.fn();
    const grid = create(canvas, { sequence: { steps: [{ text: "A", durationMs: 100 }, { text: "B" }, { text: "C" }], autoplay: false }, onStep });
    grid.goTo(2);
    expect(grid.getStep()).toBe(0);
    for (let i = 0; i < 10; i++) grid.effect.update(16);
    expect(grid.getStep()).toBe(2);
    grid.goTo(1, { animate: false });
    grid.effect.update(16);
    expect(onStep.mock.calls).toEqual([[2], [1]]);
  });

  it.each<[string, (value: { current: number }) => PixelGridProgress]>([
    ["a function", (value) => () => value.current],
    ["a ref", (value) => value]
  ])("follows the progress of %s on every frame, instead of playing", (_name, source) => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
    let now = performance.now();
    const frame = () => frames.splice(0).forEach((callback) => callback((now += 17)));
    const value = { current: 0 };
    const steps = [{ text: "A", holdMs: 1 }, { text: "B", holdMs: 1 }, { text: "C" }];
    const grid = create(canvas, { sequence: { steps, progress: source(value) } });
    for (let i = 0; i < 20; i++) frame();
    expect(grid.getStep()).toBe(0);
    value.current = 1.4;
    frame();
    frame();
    expect(grid.getStep()).toBe(1);
    value.current = 0;
    frame();
    frame();
    expect(grid.getStep()).toBe(0);

    grid.setOptions({ sequence: { steps } });
    expect(grid.effect.getMaskTimelineState().playing).toBe(true);
  });

  it("describes its canvas with its texts, unless it is told something else", () => {
    const labels = (options: PixelGridOptions) => {
      const card = document.body.appendChild(document.createElement("div"));
      const grid = create(card, options);
      const layer = card.firstElementChild as HTMLElement;
      const read = () => ["role", "aria-label", "aria-hidden"].map((name) => layer.getAttribute(name));
      return { grid, read };
    };
    expect(labels({}).read()).toEqual([null, null, "true"]);
    expect(labels({ label: "Logo" }).read()).toEqual(["img", "Logo", null]);
    const { grid, read } = labels({ text: "HELLO" });
    expect(read()).toEqual(["img", "HELLO", null]);
    grid.setOptions({ sequence: [{ text: "ONE" }, { image: "x.png" }, { text: { text: "TWO" } }, { text: "ONE" }] });
    expect(read()).toEqual(["img", "ONE, TWO", null]);
    grid.setOptions({ text: "HELLO", label: "" });
    expect(read()).toEqual([null, null, "true"]);
  });

  it("does not change how a canvas is described if the page already does it", () => {
    canvas.setAttribute("aria-label", "Mine");
    create(canvas, { text: "HELLO" });
    expect([canvas.getAttribute("role"), canvas.getAttribute("aria-label")]).toEqual([null, "Mine"]);
  });

  it("makes the cells smaller while a text would not be readable, and puts them back", () => {
    // The text of this test is 240 px wide on a canvas of 300
    const gapOf = (grid: PixelGridInstance) => Math.ceil(size.width / Math.sqrt((grid.getStats().cells * size.width) / size.height));
    const text = "HELLO!";
    const grid = create(canvas, { gap: 10, text, drawing: "canvas2d" });
    expect(gapOf(grid)).toBe(4);
    Object.assign(size, { width: 900, height: 600 });
    observers.find(({ kind }) => kind === "resize")?.notify([]);
    expect(grid.getStats().cells).toBe(90 * 60);
    Object.assign(size, { width: 300, height: 200 });
    observers.find(({ kind }) => kind === "resize")?.notify([]);
    expect(gapOf(grid)).toBe(4);
    grid.setOptions({ gap: 10, text, legibleText: false, drawing: "canvas2d" });
    expect(grid.getStats().cells).toBe(30 * 20);
  });
});
