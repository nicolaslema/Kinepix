import type { Engine } from "@kinepix/core";
import type { PixelGridEffect } from "@kinepix/effects";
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

/** What controls a grid. In React, what `ref` gives access to. */
export interface PixelGridHandle {
  /** Sends a ripple from a point in CSS pixels, or from the center. */
  ripple(point?: Vec2): void;
  /** Continues the sequence. */
  play(): void;
  /** Stops the sequence at its current step. The rest keeps moving. */
  pause(): void;
  /** Takes the sequence back to its first step. */
  restart(): void;
  /** Goes to a step with the transition of the current one, or at once with `animate: false`. */
  goTo(step: number, options?: { animate?: boolean }): void;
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
