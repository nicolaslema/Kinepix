import type { PixelCellBuffer } from "./internal/cell-buffer";

export interface PixelGridDrawFrame {
  /** Position between the previous simulation step and the current one, from 0 to 1. */
  alpha: number;
  /** Cells up to this size are not drawn. */
  minSize: number;
  /** Changes when the cells change. */
  version: number;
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
