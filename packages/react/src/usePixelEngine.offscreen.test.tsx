import React, { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot, Root } from "react-dom/client";
import { PixelEngine } from "@pixel-engine/core";
import { usePixelEngine } from "./usePixelEngine";
import { UsePixelEngineOptions } from "./types";

type Entry = { isIntersecting: boolean };

describe("usePixelEngine offscreen pause", () => {
  let container: HTMLDivElement;
  let root: Root;
  let notify: (...entries: Entry[]) => void;
  let observers: Array<{ disconnect: ReturnType<typeof vi.fn> }>;
  let engine: PixelEngine;
  let tick: FrameRequestCallback;
  let now: number;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    observers = [];
    now = 0;
    vi.stubGlobal("IntersectionObserver", class {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(callback: (entries: Entry[]) => void) {
        observers.push(this);
        notify = (...entries) => callback(entries);
      }
    });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      tick = cb;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      setTransform: () => {}, transform: () => {}, save: () => {}, restore: () => {},
      clearRect: () => {}, fillRect: () => {}, scale: () => {}
    } as unknown as CanvasRenderingContext2D);
    container = document.body.appendChild(document.createElement("div"));
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function mount(options: Partial<UsePixelEngineOptions> = {}): void {
    function Test() {
      const { canvasRef } = usePixelEngine({ width: 100, height: 100, onReady: (e) => { engine = e; }, ...options });
      return <canvas ref={canvasRef} />;
    }
    act(() => root.render(<Test />));
  }

  it("stops offscreen and resumes without a time jump", () => {
    mount();
    const update = vi.fn();
    engine.addEntity({ active: true, update, render: () => {}, onAdd: () => {}, onRemove: () => {}, onDestroy: () => {} } as never);
    notify({ isIntersecting: false });
    expect(engine.isRunning()).toBe(false);

    now = 60_000;
    notify({ isIntersecting: true });
    expect(engine.isRunning()).toBe(true);
    now += 17;
    tick(now);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("uses the most recent entry when several arrive together", () => {
    mount();
    notify({ isIntersecting: false }, { isIntersecting: true });
    expect(engine.isRunning()).toBe(true);
  });

  it("never starts an engine it did not pause", () => {
    mount({ autoStart: false });
    notify({ isIntersecting: false });
    notify({ isIntersecting: true });
    expect(engine.isRunning()).toBe(false);
  });

  it("can be disabled", () => {
    mount({ pauseOffscreen: false });
    expect(observers).toHaveLength(0);
  });

  it("disconnects on unmount", () => {
    mount();
    act(() => root.render(null));
    expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
  });
});
