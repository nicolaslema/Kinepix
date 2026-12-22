import { RippleInfluence } from "../../../influences/RippleInfluence";

export interface PixelGridRuntimeState {
  reactiveTime: number;
  /** Changes with the cells, so that whoever draws them knows. */
  version: number;
  activeRipples: RippleInfluence[];
  recycledRipples: RippleInfluence[];
  activeMaskWeightCache: Float32Array;
  imageMaskWeightCache: Float32Array;
  textMaskWeightCache: Float32Array;
}

export function createPixelGridRuntimeState(
  cellCount: number
): PixelGridRuntimeState {
  return {
    reactiveTime: 0,
    version: 0,
    activeRipples: [],
    recycledRipples: [],
    activeMaskWeightCache: new Float32Array(cellCount),
    imageMaskWeightCache: new Float32Array(cellCount),
    textMaskWeightCache: new Float32Array(cellCount)
  };
}

export function compactAliveRipples(
  ripples: RippleInfluence[],
  recycled?: RippleInfluence[]
): void {
  let write = 0;
  for (let read = 0; read < ripples.length; read++) {
    const ripple = ripples[read];
    if (ripple.isAlive()) {
      ripples[write++] = ripple;
    } else if (recycled) {
      recycled.push(ripple);
    }
  }
  ripples.length = write;
}
