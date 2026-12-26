import { useEffect, useRef, useState } from "react";
import { createPixelGrid, type PixelGridHandle, type PixelGridInstance, type PixelGridOptions } from "kinepix";

/** A ref for a canvas. Written out because `RefObject` means different things in the types of React 18 and 19. */
export interface CanvasRef {
  current: HTMLCanvasElement | null;
}

export type UsePixelGridOptions = PixelGridOptions;

export interface UsePixelGridResult {
  /** Attach it to a canvas whose size is set with CSS. */
  canvasRef: CanvasRef;
  /** `null` until it is created. */
  grid: PixelGridHandle | null;
  /** Why the grid could not start. */
  error: Error | null;
}

/**
 * Owns a grid bound to a canvas. Every option is applied live to the same grid, except
 * `quality`, which creates a new one. Options can be written inline: only what really changed
 * is applied.
 */
export function usePixelGrid(options: UsePixelGridOptions = {}): UsePixelGridResult {
  const { quality } = options;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latest = useRef(options);
  const [{ grid, error }, setResult] = useState<{ grid: PixelGridInstance | null; error: Error | null }>({ grid: null, error: null });

  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    try {
      const created = createPixelGrid(canvas, latest.current);
      setResult({ grid: created, error: null });
      return () => created.destroy();
    } catch (reason) {
      const failure = reason instanceof Error ? reason : new Error(String(reason));
      setResult({ grid: null, error: failure });
      latest.current.onError?.(failure);
      return undefined;
    }
  }, [quality]);

  // On every render, because options are usually written inline. The grid only applies what changed
  useEffect(() => {
    grid?.setOptions(options);
  });

  return { canvasRef, grid, error };
}
