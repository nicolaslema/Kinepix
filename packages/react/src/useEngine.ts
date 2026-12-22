import { useEffect, useRef, useState } from "react";
import { Engine, EngineOptions } from "@kinepix/core";
import { UseEngineOptions, UseEngineResult } from "./types";

function getClientSize(canvas: HTMLCanvasElement): { width: number; height: number } {
  return {
    width: Math.max(1, Math.round(canvas.clientWidth)),
    height: Math.max(1, Math.round(canvas.clientHeight))
  };
}

/**
 * Owns an `Engine` instance's lifecycle (construction, start, resize, teardown) bound to
 * a `<canvas>` via the returned `canvasRef`. SSR-safe: the engine is only constructed once
 * mounted in a browser (`typeof window !== "undefined"`).
 */
export function useEngine(options: UseEngineOptions): UseEngineResult {
  const {
    width,
    height,
    autoStart = true,
    pauseOffscreen = true,
    quality,
    loop,
    clearColor,
    devicePixelRatio,
    resizeMode = "observer",
    fitMode = "none",
    onReady,
    onDestroy,
    onHoverStart,
    onHoverEnd,
    onEngineError,
    createEngine
  } = options;

  // By value: `loop` is usually written inline, and a new object must not replace the engine
  const { fixedTimeStep, maxDelta, maxUpdatesPerFrame } = loop ?? {};
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const onReadyRef = useRef(onReady);
  const onDestroyRef = useRef(onDestroy);
  const onHoverStartRef = useRef(onHoverStart);
  const onHoverEndRef = useRef(onHoverEnd);
  const onEngineErrorRef = useRef(onEngineError);
  const createEngineRef = useRef(createEngine);
  // In state, so that replacing the engine always renders again: whoever uses it must attach to the new one
  const [currentEngine, setCurrentEngine] = useState<Engine | null>(null);

  useEffect(() => {
    onReadyRef.current = onReady;
    onDestroyRef.current = onDestroy;
    onHoverStartRef.current = onHoverStart;
    onHoverEndRef.current = onHoverEnd;
    onEngineErrorRef.current = onEngineError;
    createEngineRef.current = createEngine;
  }, [createEngine, onDestroy, onEngineError, onHoverEnd, onHoverStart, onReady]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resolvedSize =
      fitMode === "client"
        ? getClientSize(canvas)
        : { width: Math.max(1, width), height: Math.max(1, height) };

    const engineOptions: EngineOptions = {
      canvas,
      width: resolvedSize.width,
      height: resolvedSize.height,
      quality,
      loop: { fixedTimeStep, maxDelta, maxUpdatesPerFrame },
      clearColor,
      devicePixelRatio
    };

    let engine: Engine;
    try {
      engine = createEngineRef.current
        ? createEngineRef.current(engineOptions)
        : new Engine(engineOptions);
    } catch (error) {
      onEngineErrorRef.current?.(error);
      return () => {};
    }
    engineRef.current = engine;

    if (autoStart) engine.start();
    onReadyRef.current?.(engine);
    setCurrentEngine(engine);

    const toLocalPayload = (event: MouseEvent | PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        nativeEvent: event
      };
    };

    const handlePointerEnter = (event: PointerEvent) => {
      onHoverStartRef.current?.(toLocalPayload(event));
    };
    const handlePointerLeave = (event: PointerEvent) => {
      onHoverEndRef.current?.(toLocalPayload(event));
    };
    canvas.addEventListener("pointerenter", handlePointerEnter, { passive: true });
    canvas.addEventListener("pointerleave", handlePointerLeave, { passive: true });

    let cleanupResize: (() => void) | null = null;
    if (fitMode === "client") {
      const applyResize = () => {
        const currentCanvas = canvasRef.current;
        const currentEngine = engineRef.current;
        if (!currentCanvas || !currentEngine) return;
        const next = getClientSize(currentCanvas);
        currentEngine.resize(next.width, next.height);
      };

      if (resizeMode === "observer" && typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(() => applyResize());
        ro.observe(canvas);
        cleanupResize = () => ro.disconnect();
      } else if (resizeMode === "window") {
        window.addEventListener("resize", applyResize, { passive: true });
        cleanupResize = () => window.removeEventListener("resize", applyResize);
      }
    }

    let visibilityObserver: IntersectionObserver | null = null;
    if (pauseOffscreen && typeof IntersectionObserver !== "undefined") {
      let paused = false;
      visibilityObserver = new IntersectionObserver((entries) => {
        const visible = entries[entries.length - 1].isIntersecting;
        if (!visible && engine.isRunning()) {
          engine.stop();
          paused = true;
        } else if (visible && paused) {
          paused = false;
          engine.start();
        }
      });
      visibilityObserver.observe(canvas);
    }

    return () => {
      visibilityObserver?.disconnect();
      canvas.removeEventListener("pointerenter", handlePointerEnter);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      cleanupResize?.();
      const current = engineRef.current;
      if (current) {
        onDestroyRef.current?.(current);
        current.destroy();
      }
      engineRef.current = null;
      setCurrentEngine(null);
    };
  }, [
    autoStart,
    clearColor,
    devicePixelRatio,
    fitMode,
    fixedTimeStep,
    height,
    maxDelta,
    maxUpdatesPerFrame,
    pauseOffscreen,
    quality,
    resizeMode,
    width
  ]);

  return {
    canvasRef,
    engine: currentEngine,
    isReady: currentEngine !== null
  };
}
