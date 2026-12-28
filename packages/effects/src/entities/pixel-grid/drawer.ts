import type { PixelCellBuffer } from "./internal/cell-buffer";

/**
 * How to see the grid with depth. `project` of the runtime and the shader of `@kinepix/gpu`
 * apply it: turn around the vertical axis, then around the horizontal one, then perspective.
 */
export interface PixelGridProjection {
  /** Point of the grid it turns around. */
  centerX: number;
  centerY: number;
  /** Where that point is on the canvas. The grid is larger than it, to cover it when it tilts. */
  screenX: number;
  screenY: number;
  sinX: number;
  cosX: number;
  sinY: number;
  cosY: number;
  /** From the viewer to the grid, in pixels. */
  distance: number;
  /** Height of a cell that fills its gap, in pixels. */
  relief: number;
  /** How much the farthest cells fade, from 0 to 1. */
  shade: number;
  /** Heights go from minus this to this. */
  range: number;
}

export interface PixelGridDrawFrame {
  /** Position between the previous simulation step and the current one, from 0 to 1. */
  alpha: number;
  /** Cells up to this size are not drawn. */
  minSize: number;
  /** Changes when the cells change. */
  version: number;
  /** Null when the grid is flat. */
  projection: PixelGridProjection | null;
}

/** Draws the cells in place of Canvas 2D, like `createGridDrawer` of `@kinepix/gpu`. */
export interface PixelGridDrawer {
  /**
   * Draws the layers in order: the grid, and over it the pixels that travel between masks, if
   * there are any. The cells must not be modified. Returns false when it cannot draw this frame, and then
   * Canvas 2D does it.
   */
  draw(context: CanvasRenderingContext2D, layers: ReadonlyArray<Readonly<PixelCellBuffer>>, frame: PixelGridDrawFrame): boolean;
  /** Called when the effect is destroyed or gets another drawer. */
  dispose?(): void;
}
