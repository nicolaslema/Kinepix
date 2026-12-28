import { useEffect, useRef, useState } from "react";
import { createPixelField, type PixelField, type PixelFieldOptions, type Shape } from "@kinepix/gpu";

/** A number, or a function or ref that is read on every frame without rendering React. */
export type ProgressSource = number | (() => number) | { readonly current: number };

/** A ref for a canvas. Written out because `RefObject` means different things in the types of React 18 and 19. */
export interface CanvasRef {
  current: HTMLCanvasElement | null;
}

export interface UsePixelFieldOptions extends Omit<PixelFieldOptions, "canvas" | "random" | "progress"> {
  /** From 0 to `shapes.length - 1`. Default `0`. */
  progress?: ProgressSource;
  /** Pixels react to the pointer, even when there is content over the canvas. Default `true`. */
  pointer?: boolean;
  /** Each press on the canvas area sends a ring outwards. Default `true`. */
  pulseOnPress?: boolean;
}

export interface UsePixelFieldResult {
  /** Attach it to a canvas whose size is set with CSS. */
  canvasRef: CanvasRef;
  /** `null` until it is created. */
  field: PixelField | null;
  /** Why the field could not start, for example because WebGL2 is not available. */
  error: Error | null;
}

function readProgress(source: ProgressSource | undefined): number {
  if (typeof source === "function") return source();
  return typeof source === "object" ? source.current : (source ?? 0);
}

function sameShapes(a: readonly Shape[], b: readonly Shape[]): boolean {
  return a.length === b.length && a.every((shape, i) => shape === b[i]);
}

/**
 * Owns a `PixelField` bound to a canvas. Changes to `shapes`, `count`, `progress` and the
 * callbacks are applied to the same field; `background`, `maxPixelRatio`, `reducedMotion`
 * and `adaptive` create a new one.
 */
export function usePixelField(options: UsePixelFieldOptions): UsePixelFieldResult {
  const { shapes, count, progress, background, maxPixelRatio, reducedMotion, adaptive } = options;
  const { pointer = true, pulseOnPress = true } = options;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latest = useRef(options);
  const applied = useRef({ shapes, count });
  const [{ field, error }, setResult] = useState<Pick<UsePixelFieldResult, "field" | "error">>({
    field: null,
    error: null
  });

  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const current = latest.current;
    let created: PixelField;
    try {
      created = createPixelField({
        canvas,
        shapes: current.shapes,
        count: current.count,
        progress: readProgress(current.progress),
        background,
        maxPixelRatio,
        reducedMotion,
        adaptive,
        onQualityChange: (next) => latest.current.onQualityChange?.(next),
        onError: (reason) => latest.current.onError?.(reason)
      });
    } catch (reason) {
      const failure = reason instanceof Error ? reason : new Error(String(reason));
      setResult({ field: null, error: failure });
      current.onError?.(failure);
      return;
    }
    applied.current = { shapes: current.shapes, count: current.count };
    setResult({ field: created, error: null });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => created.resize(canvas.clientWidth, canvas.clientHeight));
      observer.observe(canvas);
    }
    return () => {
      observer?.disconnect();
      created.destroy();
    };
  }, [adaptive, background, maxPixelRatio, reducedMotion]);

  // Before starting the loop, so that each frame uses the progress read just before it
  const readsEveryFrame = progress !== undefined && typeof progress !== "number";
  useEffect(() => {
    if (!field || !readsEveryFrame) return;
    let frame = 0;
    const follow = (): void => {
      frame = requestAnimationFrame(follow);
      field.setProgress(readProgress(latest.current.progress));
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [field, readsEveryFrame]);

  useEffect(() => {
    if (typeof progress === "number") field?.setProgress(progress);
  }, [field, progress]);

  useEffect(() => {
    if (!field || sameShapes(applied.current.shapes, shapes)) return;
    applied.current.shapes = shapes;
    field.setShapes(shapes);
  }, [field, shapes]);

  useEffect(() => {
    if (!field || count === undefined || applied.current.count === count) return;
    applied.current.count = count;
    field.setCount(count);
  }, [field, count]);

  useEffect(() => {
    field?.start();
  }, [field]);

  // On the window: the canvas does not receive events, because it must not block the content
  useEffect(() => {
    if (!field || (!pointer && !pulseOnPress)) return;
    const locate = (event: PointerEvent): [number, number] | null => {
      const box = canvasRef.current?.getBoundingClientRect();
      if (!box) return null;
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      return x >= 0 && y >= 0 && x <= box.width && y <= box.height ? [x, y] : null;
    };
    const move = (event: PointerEvent): void => field.setPointer(locate(event));
    const leave = (): void => field.setPointer(null);
    const release = (event: PointerEvent): void => {
      if (event.pointerType !== "mouse") leave(); // a finger that is lifted is no longer there
    };
    const press = (event: PointerEvent): void => {
      const point = locate(event);
      if (point) field.pulse(point);
    };
    const passive = { passive: true };
    if (pointer) {
      window.addEventListener("pointermove", move, passive);
      window.addEventListener("pointerup", release, passive);
      window.addEventListener("pointercancel", leave, passive);
      document.documentElement.addEventListener("pointerleave", leave, passive);
    }
    if (pulseOnPress) window.addEventListener("pointerdown", press, passive);
    return () => {
      leave();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("pointerdown", press);
    };
  }, [field, pointer, pulseOnPress]);

  return { canvasRef, field, error };
}
