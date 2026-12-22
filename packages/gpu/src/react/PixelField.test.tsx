import React, { act, createRef, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PixelField as Instance, PixelFieldOptions, Shape } from "@kinepix/gpu";
import { PixelField, useScrollProgress, type PixelFieldProps } from "./index";

const mock = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@kinepix/gpu", () => ({ createPixelField: mock.create }));

type Fake = { [K in keyof Instance]: ReturnType<typeof vi.fn> };
const shape = (): Shape => ({ build: () => ({ positions: new Float32Array(), colors: new Uint8Array() }) });
const shapes = [shape(), shape()];

describe("PixelField", () => {
  let container: HTMLDivElement;
  let root: Root;
  let fields: Fake[];
  let frames: FrameRequestCallback[];

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    fields = [];
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => { frames[id - 1] = () => {}; });
    mock.create.mockReset().mockImplementation(() => {
      const names = ["setProgress", "setPointer", "pulse", "setShapes", "setCount", "resize", "start", "stop", "destroy", "getStats"];
      const field = Object.fromEntries(names.map((name) => [name, vi.fn()])) as unknown as Fake;
      fields.push(field);
      return field;
    });
    container = document.body.appendChild(document.createElement("div"));
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const render = (props: Partial<PixelFieldProps> = {}) =>
    act(() => root.render(<PixelField shapes={shapes} {...props} />));
  const options = (): PixelFieldOptions => mock.create.mock.calls[0][0];

  it("creates, starts and destroys a single field", () => {
    const ref = createRef<Instance>();
    act(() => root.render(<PixelField ref={ref} shapes={shapes} count={500} progress={1} />));
    expect(options()).toMatchObject({ shapes, count: 500, progress: 1, canvas: container.querySelector("canvas") });
    expect(fields[0].start).toHaveBeenCalledTimes(1);
    expect(ref.current).toBe(fields[0]);
    act(() => root.render(null));
    expect(fields[0].destroy).toHaveBeenCalledTimes(1);
  });

  it("applies progress, count, shapes and callbacks without creating it again", () => {
    render({ progress: 0, count: 500, onError: vi.fn() });
    const onError = vi.fn();
    const next = [shapes[0], shape()];
    render({ progress: 0.5, count: 900, shapes: next, onError });
    expect(mock.create).toHaveBeenCalledTimes(1);
    expect(fields[0].setProgress).toHaveBeenLastCalledWith(0.5);
    expect(fields[0].setCount).toHaveBeenCalledWith(900);
    expect(fields[0].setShapes).toHaveBeenCalledWith(next);
    options().onError?.(new Error("404"));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("ignores a new array with the same shapes", () => {
    render();
    render({ shapes: [...shapes] });
    expect(fields[0].setShapes).not.toHaveBeenCalled();
  });

  it.each([
    ["function", (value: { current: number }) => () => value.current],
    ["ref", (value: { current: number }) => value]
  ])("reads progress from a %s on every frame, without rendering", (_name, source) => {
    const value = { current: 0.2 };
    render({ progress: source(value) });
    expect(options().progress).toBe(0.2);
    value.current = 0.7;
    frames.at(-1)?.(0);
    expect(fields[0].setProgress).toHaveBeenLastCalledWith(0.7);
  });

  it("is safe in StrictMode", () => {
    act(() => root.render(<StrictMode><PixelField shapes={shapes} /></StrictMode>));
    expect(fields).toHaveLength(2);
    expect(fields[0].destroy).toHaveBeenCalledTimes(1);
    expect(fields[0].start).not.toHaveBeenCalled();
    expect(fields[1].start).toHaveBeenCalled();
    expect(fields[1].destroy).not.toHaveBeenCalled();
  });

  it("shows the fallback when it cannot start", () => {
    mock.create.mockImplementation(() => { throw new Error("no WebGL2"); });
    const onError = vi.fn();
    render({ fallback: <img src="/poster.webp" alt="" />, onError });
    expect(container.querySelector("canvas")).toBeNull();
    expect(container.querySelector("img")).not.toBeNull();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "no WebGL2" }));
  });

  it("is decorative and lets clicks through, unless it has a label", () => {
    const html = renderToString(<PixelField shapes={shapes} />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("pointer-events:none");
    expect(mock.create).not.toHaveBeenCalled();
    const labelled = renderToString(<PixelField shapes={shapes} aria-label="A sea of pixels" />);
    expect(labelled).toContain('role="img"');
    expect(labelled).not.toContain("aria-hidden");
  });

  it("follows the pointer from the window, in canvas coordinates", () => {
    render();
    const canvas = container.querySelector("canvas") as HTMLCanvasElement;
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 20, 100, 50));
    const send = (type: string, clientX: number, clientY: number) =>
      window.dispatchEvent(new MouseEvent(type, { clientX, clientY }));
    send("pointermove", 30, 40);
    expect(fields[0].setPointer).toHaveBeenLastCalledWith([20, 20]);
    send("pointermove", 300, 40);
    expect(fields[0].setPointer).toHaveBeenLastCalledWith(null);
    send("pointerdown", 60, 45);
    send("pointerdown", 0, 0);
    expect(fields[0].pulse.mock.calls).toEqual([[[50, 25]]]);

    render({ pointer: false, pulseOnPress: false });
    fields[0].setPointer.mockClear();
    send("pointermove", 30, 40);
    send("pointerdown", 60, 45);
    expect(fields[0].setPointer).not.toHaveBeenCalled();
    expect(fields[0].pulse).toHaveBeenCalledTimes(1);
  });

  it("useScrollProgress is continuous, reversible and stable", () => {
    let read = (): number => -1;
    let top = 0;
    let height = 3000;
    const element = { getBoundingClientRect: () => ({ top, height }) } as Element;
    function Test() {
      read = useScrollProgress({ current: element }, 3);
      return null;
    }
    act(() => root.render(<Test />));
    vi.stubGlobal("innerHeight", 1000);
    const at = (value: number) => { top = value; return read(); };
    expect([at(500), at(0), at(-1000), at(-2000), at(-2500), at(-1000)]).toEqual([0, 0, 1.5, 3, 3, 1.5]);
    height = 200;
    expect([at(1000), at(400), at(-200)]).toEqual([0, 1.5, 3]);
  });
});
