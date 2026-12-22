import { PixelCellBuffer, resetCells } from "./cell-buffer";
import { InfluenceManager } from "../../../influences/InfluenceManager";
import { compactAliveRipples, PixelGridRuntimeState } from "./runtime-state";
import { MaskStateMachine } from "./mask-state-machine";
import { FrameGate } from "./frame-gate";

interface UpdatePipelineParams {
  delta: number;
  buffer: PixelCellBuffer;
  expandEase: number;
  runtime: PixelGridRuntimeState;
  influenceManager: InfluenceManager;
  maskState: MaskStateMachine;
  getCellIndex: (x: number, y: number) => number;
  prepareMaskWeightRecompute: () => boolean;
  writeCellMaskWeights: (buffer: PixelCellBuffer, index: number) => void;
  applyHoverBreathingAndRipple: () => void;
  /** Moves the pixels that travel between masks, once the grid is ready. */
  placeTravelers?: () => void;
  advancePostEffects: () => void;
  applyPostEffects: () => void;
  frameGate?: FrameGate;
}

const REFERENCE_STEP_MS = 1000 / 60;

/**
 * `expandEase` is defined per 60 Hz step. Converting it to the actual step makes cells grow
 * at the same speed for every quality profile. Values above 1 (overshoot) have no
 * equivalent for a fractional step, so they apply as they are.
 */
function resolveStepEase(expandEase: number, delta: number): number {
  if (expandEase >= 1) return expandEase;
  return 1 - Math.pow(1 - expandEase, delta / REFERENCE_STEP_MS);
}

// Below this, a cell that is disappearing is set to 0. It is far smaller than anything drawn,
// and without it the size would take many seconds to reach 0 by halving forever.
const VANISHED_SIZE = 1e-6;

export function runPixelGridUpdatePipeline(
  params: UpdatePipelineParams
): void {
  const { buffer, delta } = params;

  // Clocks always advance, also on skipped frames, so motion resumes where it should be.
  params.runtime.reactiveTime += delta;
  params.influenceManager.update(delta);
  compactAliveRipples(
    params.runtime.activeRipples,
    params.runtime.recycledRipples
  );
  params.maskState.update(delta);
  params.advancePostEffects();

  if (params.frameGate?.canSkip(delta)) return;

  resetCells(buffer);
  if (params.prepareMaskWeightRecompute()) {
    for (let i = 0; i < buffer.count; i++) params.writeCellMaskWeights(buffer, i);
  }

  params.influenceManager.apply(buffer, params.getCellIndex);
  params.maskState.travel?.applyTo(buffer);
  params.applyHoverBreathingAndRipple();
  params.applyPostEffects();
  params.placeTravelers?.();

  const ease = resolveStepEase(params.expandEase, delta);
  const { size, targetSize } = buffer;
  for (let i = 0; i < buffer.count; i++) {
    const next = size[i] + (targetSize[i] - size[i]) * ease;
    size[i] = targetSize[i] === 0 && next < VANISHED_SIZE && next > 0 ? 0 : next;
  }
  params.runtime.version++;
  params.frameGate?.finish(buffer);
}
