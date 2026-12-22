import type { Engine } from "@kinepix/core";
import type { PixelGridEffect } from "@kinepix/effects";
import type { GridDrawer } from "@kinepix/gpu";
import type { Vec2 } from "./types";

export interface PixelGridStats {
  cells: number;
  /** Cells that are lit. */
  active: number;
  ripples: number;
  fps: number;
  /** What drew the last frame. */
  drawing: "webgl2" | "canvas2d";
}

/** What `ref` gives access to. */
export interface PixelGridHandle {
  /** Sends a ripple from a point in CSS pixels, or from the center. */
  ripple(point?: Vec2): void;
  /** Continues the sequence. */
  play(): void;
  /** Stops the sequence at its current step. The rest keeps moving. */
  pause(): void;
  /** Takes the sequence back to its first step. */
  restart(): void;
  /** Index of the current step of the sequence, or -1 without one. */
  getStep(): number;
  /** Starts the animation again after `stop`. */
  start(): void;
  /** Freezes the whole canvas. */
  stop(): void;
  getStats(): PixelGridStats;
  /** For what the props do not cover, like adding your own entities with `engine.addEntity`. */
  readonly engine: Engine;
  readonly effect: PixelGridEffect;
}

/** The handle, plus what only the hook uses. */
export interface GridInstance extends PixelGridHandle {
  setDrawer(drawer: GridDrawer | null): void;
  setInView(inView: boolean): void;
}

export function createHandle(engine: Engine, effect: PixelGridEffect): GridInstance {
  let drawer: GridDrawer | null = null;
  let started = true;
  let inView = true;
  const sync = (): void => {
    if (started && inView) engine.start();
    else engine.stop();
  };

  return {
    engine,
    effect,
    ripple(point) {
      const { width, height } = engine.getSize();
      const [x, y] = point ?? [width / 2, height / 2];
      effect.triggerRipple(x, y);
    },
    play: () => effect.playMaskTimeline(),
    pause: () => effect.pauseMaskTimeline(),
    restart: () => effect.resetMaskTimeline(),
    getStep: () => effect.getMaskTimelineState().stepIndex,
    start() {
      started = true;
      sync();
    },
    stop() {
      started = false;
      sync();
    },
    getStats() {
      const { totalCells, activeCells, activeRipples } = effect.getDebugSnapshot();
      return {
        cells: totalCells,
        active: activeCells,
        ripples: activeRipples,
        fps: engine.isRunning() ? engine.getFPS() : 0,
        drawing: drawer?.getBackend() ?? "canvas2d"
      };
    },
    setDrawer(next) {
      drawer = next;
      effect.setDrawer(next);
    },
    setInView(next) {
      inView = next;
      sync();
    }
  };
}
