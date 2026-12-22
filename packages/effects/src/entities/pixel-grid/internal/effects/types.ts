import { PixelCellBuffer } from "../cell-buffer";

export interface PixelGridPostEffect {
  readonly id: string;
  readonly order: number;
  update(delta: number): void;
  apply(buffer: PixelCellBuffer): void;
  /** `map[i]` is the previous index of cell `i`, or -1 for a new cell. */
  resize?(buffer: PixelCellBuffer, map: Int32Array): void;
  dispose?(): void;
}
