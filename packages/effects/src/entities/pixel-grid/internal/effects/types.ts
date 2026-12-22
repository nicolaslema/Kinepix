import { PixelCellBuffer } from "../cell-buffer";

export interface PixelGridPostEffect {
  readonly id: string;
  readonly order: number;
  update(delta: number): void;
  apply(buffer: PixelCellBuffer): void;
  /** `map[i]` is the previous index of cell `i`, or -1 for a new cell. */
  resize?(buffer: PixelCellBuffer, map: Int32Array): void;
  /** Called after the options changed in place, for effects that keep something derived from them. */
  configure?(buffer: PixelCellBuffer): void;
  /**
   * True when another frame would give the same cells, if the rest of the grid stays as it
   * is. Called after `update`. An effect without it keeps the grid computing every frame.
   */
  isIdle?(hasActiveCells: boolean): boolean;
  dispose?(): void;
}
