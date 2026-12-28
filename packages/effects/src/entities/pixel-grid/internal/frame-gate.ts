import { hasActiveCells, isSettled, PixelCellBuffer } from "./cell-buffer";

interface FrameGateParams {
  pointer: { x: number; y: number; inside: boolean; down: boolean };
  /** A number that changes with the influences, or null if they move on their own. */
  getInfluencesVersion(): number | null;
  /** False when anything else in the grid changes on its own over time. */
  isStill(hasActiveCells: boolean): boolean;
}

export interface FrameGate {
  /** True when computing this frame would leave every cell exactly as it is. */
  canSkip(delta: number): boolean;
  /** True when every cell is where it was in the previous frame. */
  isSettled(): boolean;
  /** Call after computing a frame. */
  finish(buffer: PixelCellBuffer): void;
  /** Call when options or the grid itself change. */
  invalidate(): void;
}

/** Decides when the grid is at rest, so idle frames cost almost nothing. */
export function createFrameGate({ pointer, getInfluencesVersion, isStill }: FrameGateParams): FrameGate {
  let settled = false;
  let still = false;
  let active = false;
  let last = { version: -1, x: NaN, y: NaN, inside: false, down: false, delta: NaN };

  return {
    canSkip(delta) {
      const version = isStill(active) ? getInfluencesVersion() : null;
      still = version !== null;
      const same =
        settled && version === last.version && delta === last.delta &&
        pointer.x === last.x && pointer.y === last.y &&
        pointer.inside === last.inside && pointer.down === last.down;
      if (same) return true;
      if (version !== null) {
        last = { version, delta, x: pointer.x, y: pointer.y, inside: pointer.inside, down: pointer.down };
      }
      settled = false;
      return false;
    },

    isSettled: () => settled,

    finish(buffer) {
      active = hasActiveCells(buffer);
      settled = still && isSettled(buffer);
    },

    invalidate() {
      settled = false;
    }
  };
}
