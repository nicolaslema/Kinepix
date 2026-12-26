import { useEffect, useRef, useState } from "react";
import { Canvas2DRenderer, Engine } from "@kinepix/core";
import { PixelGridEffect } from "@kinepix/effects";
import { createGridDrawer } from "@kinepix/gpu";
import { createHandle, type GridInstance, type PixelGridHandle } from "./handle";
import { isEqual } from "./internal/data";
import { useMediaQuery } from "./internal/useMediaQuery";
import { watchPixelRatio } from "./internal/watchPixelRatio";
import { resolvePixelGridOptions, type PixelGridSetup } from "./resolve";
import type { CanvasRef, UsePixelGridOptions, Vec2 } from "./types";
import { useAppear } from "./useAppear";
import { useScrollRipples } from "./useScrollRipples";

export interface UsePixelGridResult {
  /** Attach it to a canvas whose size is set with CSS. */
  canvasRef: CanvasRef;
  /** `null` until it is created. */
  grid: PixelGridHandle | null;
  /** Why the grid could not start. */
  error: Error | null;
}

const toError = (reason: unknown): Error => (reason instanceof Error ? reason : new Error(String(reason)));

/**
 * Owns a `PixelGridEffect` bound to a canvas. Every option is applied live to the same grid,
 * except `quality`, which creates a new one. Options can be written inline: only what really
 * changed is applied.
 */
export function usePixelGrid(options: UsePixelGridOptions = {}): UsePixelGridResult {
  const { quality, maxPixelRatio = 2, drawing = "auto", pointer = true, ripple } = options;
  const systemIsDark = useMediaQuery("(prefers-color-scheme: dark)");
  const reducedBySystem = useMediaQuery("(prefers-reduced-motion: reduce)");
  const reducedMotion =
    options.reducedMotion === "always" || (options.reducedMotion !== "never" && reducedBySystem);
  const setup = resolvePixelGridOptions(options, systemIsDark);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latest = useRef({ options, setup, maxPixelRatio, reducedMotion });
  const applied = useRef<{ setup: PixelGridSetup; reducedMotion: boolean } | null>(null);
  const [{ grid, error }, setResult] = useState<{ grid: GridInstance | null; error: Error | null }>({ grid: null, error: null });

  useEffect(() => {
    latest.current = { options, setup, maxPixelRatio, reducedMotion };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const pixelRatio = (): number => Math.min(latest.current.maxPixelRatio, window.devicePixelRatio || 1);
    const current = latest.current.setup;
    let created: GridInstance;
    try {
      const [width, height] = [canvas.clientWidth, canvas.clientHeight];
      const engine = new Engine({
        canvas, width, height, quality, devicePixelRatio: pixelRatio(), clearColor: null,
        rendererFactory: (target) => new Canvas2DRenderer(target, { setStyle: false })
      });
      const effect = new PixelGridEffect(engine, width, height, current.config, current.influenceOptions, {
        onMaskError: ({ src, reason }) => latest.current.options.onError?.(new Error(`Image "${src}": ${reason}`))
      });
      engine.addEntity(effect);
      created = createHandle(engine, effect);
    } catch (reason) {
      const failure = toError(reason);
      setResult({ grid: null, error: failure });
      latest.current.options.onError?.(failure);
      return undefined;
    }
    applied.current = { setup: current, reducedMotion: latest.current.reducedMotion };
    setResult({ grid: created, error: null });

    const resize = (): void => {
      const [width, height] = [canvas.clientWidth, canvas.clientHeight];
      created.effect.resize(width, height);
      created.engine.resize(width, height, pixelRatio());
      created.engine.redraw(); // resizing clears the canvas, and the next frame comes after painting
    };
    const observers: Array<ResizeObserver | IntersectionObserver> = [];
    if (typeof ResizeObserver !== "undefined") {
      let warned = false;
      observers.push(new ResizeObserver(() => {
        resize();
        if (warned || canvas.clientHeight > 0 || canvas.clientWidth === 0) return;
        warned = true;
        console.warn("[@kinepix/react] The grid has no height, so nothing shows. Give a height to it or to its container.");
      }));
    }
    if (typeof IntersectionObserver !== "undefined") {
      observers.push(new IntersectionObserver((entries) => created.setInView(entries[entries.length - 1].isIntersecting)));
    }
    for (const observer of observers) observer.observe(canvas);
    const stopWatching = watchPixelRatio(resize);
    created.start();

    return () => {
      stopWatching();
      for (const observer of observers) observer.disconnect();
      created.engine.destroy();
    };
  }, [quality]);

  // On every render, because options are usually written inline. Comparing them is cheap
  useEffect(() => {
    if (!grid) return;
    const previous = applied.current;
    applied.current = { setup, reducedMotion };
    if (previous?.reducedMotion === reducedMotion && isEqual(previous.setup, setup)) return;
    grid.effect.setOptions(setup.config, setup.influenceOptions);
  });

  useEffect(() => {
    grid?.setDrawer(drawing === "auto" ? createGridDrawer() : null);
  }, [grid, drawing]);

  useEffect(() => {
    if (!grid) return;
    const { width, height } = grid.engine.getSize();
    grid.engine.resize(width, height, Math.min(maxPixelRatio, window.devicePixelRatio || 1));
    grid.engine.redraw();
  }, [grid, maxPixelRatio]);

  // On the window: the canvas is usually behind the content and must not block it
  const trigger = ripple === false ? "none" : ((typeof ripple === "object" ? ripple.trigger : undefined) ?? "click");
  useEffect(() => {
    if (!grid) return undefined;
    const input = grid.engine.getInput();
    let isDown = false;
    const locate = (event: MouseEvent): Vec2 | null => {
      const box = canvasRef.current?.getBoundingClientRect();
      if (!box) return null;
      const [x, y] = [event.clientX - box.left, event.clientY - box.top];
      return x >= 0 && y >= 0 && x <= box.width && y <= box.height ? [x, y] : null;
    };
    const follow = (event: PointerEvent): void => {
      const point = locate(event);
      if (!point) isDown = false;
      input.setPointer(point && { x: point[0], y: point[1], isDown });
    };
    const leave = (): void => {
      isDown = false;
      input.setPointer(null);
    };
    const press = (event: PointerEvent): void => {
      isDown = true;
      follow(event);
    };
    const release = (event: PointerEvent): void => {
      isDown = false;
      if (event.pointerType === "mouse") follow(event);
      else leave(); // a finger that is lifted is no longer there
    };
    const sendRipple = (event: MouseEvent): void => {
      const point = locate(event);
      if (!point) return;
      grid.ripple(point);
      latest.current.options.onRipple?.(point);
    };

    const listeners: Array<[EventTarget, string, (event: never) => void]> = [];
    if (pointer) {
      listeners.push(
        [window, "pointermove", follow], [window, "pointerdown", press], [window, "pointerup", release],
        [window, "pointercancel", leave], [document.documentElement, "pointerleave", leave]
      );
    }
    if (trigger !== "none") listeners.push([window, trigger === "press" ? "pointerdown" : "click", sendRipple]);
    for (const [target, type, listener] of listeners) target.addEventListener(type, listener as EventListener, { passive: true });
    return () => {
      leave();
      for (const [target, type, listener] of listeners) target.removeEventListener(type, listener as EventListener);
    };
  }, [grid, pointer, trigger]);

  useScrollRipples(canvasRef, grid, options.scrollRipples);
  useAppear(canvasRef, grid, options.appear, reducedMotion);

  return { canvasRef, grid, error };
}
