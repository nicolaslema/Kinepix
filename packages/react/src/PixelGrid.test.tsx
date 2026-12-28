import { act, createRef, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Engine } from "@kinepix/core";
import { PixelGridEffect } from "@kinepix/effects";
import { PixelGrid } from "./PixelGrid";
import type { PixelGridHandle } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
let observers: Array<{ kind: string; notify: (entries: unknown[]) => void; disconnected: boolean }>;
const size = { width: 300, height: 200 };

const render = (node: ReactNode): void => act(() => root.render(node));
const fire = (type: string, x: number, y: number, target: EventTarget = window, extra = {}): void => {
  const event = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true });
  act(() => void target.dispatchEvent(Object.assign(event, { pointerType: "mouse", ...extra })));
};
const create = (props: Parameters<typeof PixelGrid>[0] = {}): PixelGridHandle => {
  const ref = createRef<PixelGridHandle>();
  render(<PixelGrid ref={ref} {...props} />);
  return ref.current as PixelGridHandle;
};
const pointerOf = (grid: PixelGridHandle) => grid.engine.getInput().getMouse();

beforeEach(() => {
  observers = [];
  const observer = (kind: string) => class {
    private readonly state: (typeof observers)[number];
    constructor(notify: (entries: unknown[]) => void) {
      this.state = { kind, notify, disconnected: false };
      observers.push(this.state);
    }
    observe(): void {}
    disconnect(): void {
      this.state.disconnected = true;
    }
  };
  vi.stubGlobal("ResizeObserver", observer("resize"));
  vi.stubGlobal("IntersectionObserver", observer("intersection"));
  Object.assign(size, { width: 300, height: 200 });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => size.height);
  vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockImplementation(() =>
    ({ left: 10, top: 20, right: 310, bottom: 220, ...size }) as DOMRect);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    save() {}, restore() {}, setTransform() {}, scale() {}, transform() {}, clearRect() {}, fillRect() {}, fillText() {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }),
    measureText: () => ({ width: 60, actualBoundingBoxAscent: 30, actualBoundingBoxDescent: 10 })
  } as unknown as CanvasRenderingContext2D);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PixelGrid", () => {
  it("fills its container without fixing the CSS size of the canvas", () => {
    const grid = create();
    const canvas = host.querySelector("canvas") as HTMLCanvasElement;
    expect(grid.engine.getSize()).toEqual({ width: 300, height: 200 });
    expect([canvas.style.width, canvas.style.height, canvas.style.pointerEvents]).toEqual(["100%", "100%", "none"]);

    Object.assign(size, { width: 500, height: 100 });
    act(() => observers.find(({ kind }) => kind === "resize")?.notify([]));
    expect(grid.engine.getSize()).toEqual({ width: 500, height: 100 });
    expect(grid.getStats().cells).toBe(Math.ceil(500 / 7) * Math.ceil(100 / 7));
    expect(canvas.style.width).toBe("100%");
  });

  it("shows its content without wrappers, and passes id, class and style to the container", () => {
    render(<PixelGrid id="a" className="card" style={{ height: 80 }}><button>Comprar</button></PixelGrid>);
    const container = host.firstElementChild as HTMLElement;
    expect([container.id, container.className, container.style.height, container.style.width]).toEqual(["a", "card", "80px", "100%"]);
    expect(container.querySelector("button")?.parentElement).toBe(container);
  });

  it("is decorative unless it has a label", () => {
    create();
    expect(host.querySelector("canvas")?.getAttribute("aria-hidden")).toBe("true");
    render(<PixelGrid aria-label="Logo" />);
    const canvas = host.querySelector("canvas");
    expect([canvas?.getAttribute("role"), canvas?.getAttribute("aria-label"), canvas?.getAttribute("aria-hidden")]).toEqual(["img", "Logo", null]);
  });

  it("applies changed props to the same grid, and ignores inline objects that did not change", () => {
    const setOptions = vi.spyOn(PixelGridEffect.prototype, "setOptions");
    const ref = createRef<PixelGridHandle>();
    const view = (gap: number) => <PixelGrid ref={ref} gap={gap} text={{ text: "A" }} ripple={{ speed: 0.4 }} waveWobble noise={[{ pattern: "cells" }]} />;
    render(view(10));
    const { effect, engine } = ref.current as PixelGridHandle;
    render(view(10));
    render(view(10));
    expect(setOptions).not.toHaveBeenCalled();

    render(view(20));
    expect(setOptions).toHaveBeenCalledTimes(1);
    expect(ref.current?.effect).toBe(effect);
    expect(ref.current?.engine).toBe(engine);
    expect(ref.current?.getStats().cells).toBe(15 * 10);
  });

  it("creates a new grid only when quality changes, and destroys the previous one", () => {
    const destroy = vi.spyOn(Engine.prototype, "destroy");
    const ref = createRef<PixelGridHandle>();
    render(<PixelGrid ref={ref} quality="low" />);
    const first = ref.current;
    render(<PixelGrid ref={ref} quality="high" drawing="canvas2d" maxPixelRatio={1} pointer={false} theme="dark" />);
    expect(ref.current).not.toBe(first);
    expect(ref.current?.engine.getQuality()).toBe("high");
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("survives StrictMode and leaves nothing running when it unmounts", () => {
    const created = vi.spyOn(Engine.prototype, "start");
    const destroy = vi.spyOn(Engine.prototype, "destroy");
    const ref = createRef<PixelGridHandle>();
    render(<StrictMode><PixelGrid ref={ref} scrollRipples appear debug /></StrictMode>);
    const grid = ref.current as PixelGridHandle;
    expect(grid.engine.isRunning()).toBe(true);
    expect(created).toHaveBeenCalled();
    render(null);
    expect(grid.engine.isRunning()).toBe(false);
    expect(destroy).toHaveBeenCalledTimes(2);
    expect(observers.every(({ disconnected }) => disconnected)).toBe(true);
    expect(ref.current).toBeNull();
  });

  it("follows the pointer over its content, and forgets it outside", () => {
    const ref = createRef<PixelGridHandle>();
    render(<PixelGrid ref={ref}><button>Comprar</button></PixelGrid>);
    const grid = ref.current as PixelGridHandle;
    fire("pointermove", 60, 70, host.querySelector("button") as HTMLElement);
    expect(pointerOf(grid)).toMatchObject({ x: 50, y: 50, inside: true, isDown: false });
    fire("pointerdown", 60, 70);
    expect(pointerOf(grid).isDown).toBe(true);
    fire("pointerup", 60, 70);
    expect(pointerOf(grid)).toMatchObject({ inside: true, isDown: false });
    fire("pointermove", 5, 70);
    expect(pointerOf(grid).inside).toBe(false);
    fire("pointermove", 60, 70);
    fire("pointerup", 60, 70, window, { pointerType: "touch" });
    expect(pointerOf(grid).inside).toBe(false);

    render(<PixelGrid ref={ref} pointer={false} />);
    fire("pointermove", 60, 70);
    expect(pointerOf(grid).inside).toBe(false);
  });

  it("sends ripples on click, on press, or only from the ref", () => {
    const onRipple = vi.fn();
    const grid = create({ onRipple });
    const ripples = () => grid.getStats().ripples;
    fire("click", 110, 70);
    fire("click", 500, 70); // outside
    expect(onRipple.mock.calls).toEqual([[[100, 50]]]);
    expect(ripples()).toBe(1);
    render(<PixelGrid ripple={{ trigger: "press" }} />);
    fire("click", 110, 70);
    expect(ripples()).toBe(1);
    fire("pointerdown", 110, 70);
    expect(ripples()).toBe(2);
    render(<PixelGrid ripple={{ trigger: "none" }} />);
    fire("pointerdown", 110, 70);
    fire("click", 110, 70);
    expect(ripples()).toBe(2);
    grid.ripple();
    expect(ripples()).toBe(3);
    render(<PixelGrid ripple={false} />);
    grid.ripple();
    expect(ripples()).toBe(3);
  });

  it("controls the sequence from the ref, and keeps its step when another prop changes", () => {
    const ref = createRef<PixelGridHandle>();
    const view = (gap: number) => <PixelGrid ref={ref} gap={gap} sequence={[{ text: "A", holdMs: 50, durationMs: 50 }, { text: "B", holdMs: 9000 }]} />;
    render(view(10));
    const grid = ref.current as PixelGridHandle;
    for (let i = 0; i < 12; i++) grid.effect.update(16);
    expect(grid.getStep()).toBe(1);
    grid.pause();
    render(view(12));
    expect(grid.effect.getMaskTimelineState()).toEqual({ stepIndex: 1, playing: false });
    grid.play();
    expect(grid.effect.getMaskTimelineState().playing).toBe(true);
    grid.restart();
    expect(grid.getStep()).toBe(0);
    render(<PixelGrid ref={ref} />);
    expect(grid.getStep()).toBe(-1);
  });

  it("stops off screen, and stays stopped when it was stopped by hand", () => {
    const grid = create();
    const see = (isIntersecting: boolean) => act(() => observers.find(({ kind }) => kind === "intersection")?.notify([{ isIntersecting }]));
    see(false);
    expect(grid.engine.isRunning()).toBe(false);
    see(true);
    expect(grid.engine.isRunning()).toBe(true);
    grid.stop();
    see(false);
    see(true);
    expect(grid.engine.isRunning()).toBe(false);
    grid.start();
    expect(grid.engine.isRunning()).toBe(true);
  });

  it("renders on the server, with its content", () => {
    expect(renderToString(<PixelGrid preset="card-soft" theme="system" appear debug>Hola</PixelGrid>)).toMatch(/<canvas[^>]*><\/canvas>Hola/);
  });

  it("reports why it could not start, and keeps showing the content", () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const onError = vi.fn();
    render(<PixelGrid onError={onError}>Hola</PixelGrid>);
    expect(onError.mock.calls[0][0].message).toContain("Canvas 2D is not available");
    expect(host.textContent).toBe("Hola");
  });

  it("reports images that fail", () => {
    const images: Array<{ onerror?: () => void }> = [];
    vi.stubGlobal("Image", class { constructor() { images.push(this); } });
    const onError = vi.fn();
    create({ image: "nope.png", onError });
    act(() => images[0].onerror?.());
    expect(onError.mock.calls[0][0].message).toBe('Image "nope.png": image failed to load');
  });

  it("warns once when it has no height", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    size.height = 0;
    create();
    const notify = observers.find(({ kind }) => kind === "resize")?.notify;
    act(() => { notify?.([]); notify?.([]); });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("has no height");
  });

  it("sends ripples when the canvas moves with the scroll, in the chosen direction", () => {
    const grid = create({ scrollRipples: { direction: "down", cooldownMs: 0 } });
    const scrollTo = (top: number) => {
      vi.mocked(HTMLCanvasElement.prototype.getBoundingClientRect).mockReturnValue({ left: 0, top, ...size } as DOMRect);
      act(() => void window.dispatchEvent(new Event("scroll")));
    };
    scrollTo(100);
    expect(grid.getStats().ripples).toBe(0);
    scrollTo(20);
    expect(grid.getStats().ripples).toBeGreaterThan(0);
  });

  it("appears as it enters the screen, and restores the canvas when it is turned off", () => {
    const grid = create({ appear: { style: "lift", distance: 40, once: true } });
    const canvas = host.querySelector("canvas") as HTMLCanvasElement;
    const observer = observers.filter(({ kind }) => kind === "intersection")[1];
    expect([canvas.style.opacity, canvas.style.transform]).toEqual(["0.15", "translateY(40px)"]);
    act(() => observer.notify([{ isIntersecting: true, intersectionRatio: 0.5, intersectionRect: { height: 100 }, rootBounds: { height: 900 } }]));
    expect([canvas.style.opacity, canvas.style.transform]).toEqual(["1", "translateY(0px)"]);
    expect(grid.getStats().ripples).toBe(1);
    expect(observer.disconnected).toBe(true);
    render(<PixelGrid />);
    expect([canvas.style.opacity, canvas.style.transform]).toEqual(["", ""]);
  });

  it("shows live numbers with debug", () => {
    render(<PixelGrid debug="bottom-right" sequence={[{ text: "A" }]} />);
    const panel = host.querySelector("pre") as HTMLElement;
    expect(panel.textContent).toMatch(/cells .*\/ \d+[\s\S]*step +1/);
    expect([panel.style.bottom, panel.style.right]).toEqual(["10px", "10px"]);
  });

  it("stays sharp when the window moves to a screen with another density", () => {
    const queries: Array<{ query: string; change: () => void }> = [];
    vi.stubGlobal("devicePixelRatio", 1);
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      addEventListener: (_type: string, change: () => void) => queries.push({ query, change }),
      removeEventListener: (_type: string, change: () => void) => {
        queries.splice(queries.findIndex((entry) => entry.change === change), 1);
      }
    }));
    const moveTo = (ratio: number) => {
      vi.stubGlobal("devicePixelRatio", ratio);
      act(() => queries.find(({ query }) => query.includes("resolution"))?.change());
    };
    create();
    const canvas = host.querySelector("canvas") as HTMLCanvasElement;
    expect(canvas.width).toBe(300);
    moveTo(2);
    expect([canvas.width, canvas.height]).toEqual([600, 400]);
    moveTo(1.5);
    expect(canvas.width).toBe(450);
    render(null);
    expect(queries).toHaveLength(0);
  });

  it("reads its text to assistive technology, also from the server, unless it is decorative", () => {
    const read = () => ["role", "aria-label", "aria-hidden"].map((name) => host.querySelector("canvas")?.getAttribute(name) ?? null);
    render(<PixelGrid text="HELLO" />);
    expect(read()).toEqual(["img", "HELLO", null]);
    render(<PixelGrid text="HELLO" aria-label="" />);
    expect(read()).toEqual([null, null, "true"]);
    render(<PixelGrid sequence={[{ text: "ONE" }, { text: "TWO" }]} />);
    expect(read()).toEqual(["img", "ONE, TWO", null]);
    expect(renderToString(<PixelGrid text="HELLO" />)).toContain('aria-label="HELLO"');
  });
});
