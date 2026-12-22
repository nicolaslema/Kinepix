import { IRenderer, type EnginePointerSource } from "@kinepix/core";
import { copySurvivingCells, createCellBuffer, createResizeMap, PixelCellBuffer } from "./cell-buffer";
import {
  PixelGridConfig,
  PixelGridInfluenceOptions,
  PixelGridMaskErrorEvent,
  ResolvedPixelGridConfig
} from "../types";
import {
  createPixelGridRuntimeState
} from "./runtime-state";
import { createMaskStateMachine } from "./mask-state-machine";
import { applyBreathingSystem } from "./breathing-system";
import { PixelRenderViewport, renderPixelCells } from "./render-pass";
import { runPixelGridUpdatePipeline } from "./update-pipeline";
import { createFrameGate } from "./frame-gate";
import { setupBaseInfluences } from "./influence-setup";
import { DEFAULT_PIXEL_GRID_RUNTIME_TUNING } from "./runtime-tuning";
import { createMaskWeightCacheCoordinator } from "./mask-weight-cache";
import { resolveGuardedGridDimensions } from "./cell-count-guard";
import { createPixelGridEffectsPipeline } from "./effects/pipeline";
import {
  applyHoverAndBreathingPass,
  applyHoverInteractionsPass,
  applyReactiveRipplePass
} from "./interaction-coordinator";

import { InfluenceManager } from "../../../influences/InfluenceManager";
import { RippleInfluence } from "../../../influences/RippleInfluence";
import { TextMaskInfluence } from "../../../influences/Masks/TextMaskInfluence";
import { ImageMaskInfluence } from "../../../influences/Masks/ImageMaskInfluence";

export interface PixelGridRuntimeController {
  update(delta: number): void;
  render(renderer: IRenderer, alpha: number): void;
  triggerRipple(x: number, y: number): void;
  /** Rebuilds the grid in place: surviving cells, masks, ripples and timeline carry over. */
  resize(width: number, height: number): void;
  destroy(): void;
  getCellBufferForDebug(): PixelCellBuffer;
  getDebugSnapshot(): {
    totalCells: number;
    activeCells: number;
    activeRipples: number;
    timeline: { playing: boolean; stepIndex: number };
  };
  playMaskTimeline(): void;
  pauseMaskTimeline(): void;
  resetMaskTimeline(): void;
  getMaskTimelineState(): { playing: boolean; stepIndex: number };
  getWarnings(): string[];
}

interface CreatePixelGridRuntimeControllerParams {
  engine: EnginePointerSource;
  width: number;
  height: number;
  config: PixelGridConfig;
  influenceOptions: PixelGridInfluenceOptions;
  resolvedConfig: ResolvedPixelGridConfig;
  onMaskError?: (event: PixelGridMaskErrorEvent) => void;
}

export function createPixelGridRuntimeController(
  params: CreatePixelGridRuntimeControllerParams
): PixelGridRuntimeController {
  let width = params.width;
  let height = params.height;
  const centerX = width * 0.5;
  const centerY = height * 0.5;

  let gridDimensions = resolveGuardedGridDimensions(
    width,
    height,
    params.config.gap,
    params.resolvedConfig.performance.maxCellsCap
  );
  let effectiveGap = gridDimensions.gap;
  let columns = gridDimensions.columns;
  let rows = gridDimensions.rows;
  let inverseGap = 1 / effectiveGap;
  const cacheSize = columns * rows;
  const runtime = createPixelGridRuntimeState(cacheSize);
  const getCellIndex = (x: number, y: number): number => x * rows + y;

  let buffer = createCellBuffer(columns, rows, effectiveGap, params.config.colors);

  const influenceManager = new InfluenceManager(
    effectiveGap,
    columns,
    rows,
    DEFAULT_PIXEL_GRID_RUNTIME_TUNING
  );

  const imageMasks = params.resolvedConfig.imageMasks.map((mask) => ({
    id: mask.id,
    type: "image" as const,
    influence: new ImageMaskInfluence(
      mask.src,
      mask.centerX ?? centerX,
      mask.centerY ?? centerY,
      {
        scale: mask.scale ?? 3,
        sampleMode: mask.sampleMode ?? "invert",
        strength: mask.strength ?? 1.5,
        threshold: mask.threshold,
        blurRadius: mask.blurRadius,
        dithering: mask.dithering,
        gap: mask.gap ?? effectiveGap,
        onError: (reason) =>
          params.onMaskError?.({ maskId: mask.id, src: mask.src, reason })
      }
    )
  }));

  const textMasks = params.resolvedConfig.textMasks.map((mask) => ({
    id: mask.id,
    type: "text" as const,
    influence: new TextMaskInfluence(
      mask.text,
      mask.centerX ?? centerX,
      mask.centerY ?? centerY,
      {
        font: mask.font ?? "bold 160px Arial",
        strength: mask.strength ?? 0.9,
        blurRadius: mask.blurRadius ?? 2,
        reveal: mask.reveal,
        onRegenerate: () => maskState.refreshTransition()
      }
    )
  }));

  const maskState = createMaskStateMachine({
    influenceManager,
    maskTimeline: params.resolvedConfig.maskTimeline,
    initialMask: params.resolvedConfig.initialMask,
    imageMasks,
    textMasks
  });
  const createMaskWeightCache = () =>
    createMaskWeightCacheCoordinator({
      buffer,
      runtime,
      maskState,
      hoverEffects: params.resolvedConfig.hoverEffects,
      rippleEffects: params.resolvedConfig.rippleEffects,
      breathing: params.resolvedConfig.breathing,
      influenceOptions: params.influenceOptions
    });
  let maskWeightCache = createMaskWeightCache();
  const renderViewport: PixelRenderViewport = {
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0
  };
  const effectsPipeline = createPixelGridEffectsPipeline({
    buffer,
    pointer: params.engine.mouse,
    effects: params.resolvedConfig.effects
  });

  const organicInfluences = setupBaseInfluences({
    engine: params.engine,
    width,
    height,
    config: params.config,
    options: params.influenceOptions,
    hoverEffects: params.resolvedConfig.hoverEffects,
    organicNoise: params.resolvedConfig.organicNoise,
    organicNoiseLayers: params.resolvedConfig.organicNoiseLayers,
    influenceManager
  });

  const maxRipples = Math.min(
    params.resolvedConfig.rippleEffects.maxRipples,
    params.resolvedConfig.performance.maxRipplesCap
  );
  const acquireRipple = (
    x: number,
    y: number,
    speed: number,
    thickness: number,
    strength: number,
    maxRadius: number
  ): RippleInfluence => {
    const recycled = runtime.recycledRipples.pop();
    if (recycled) {
      recycled.reset(
        x,
        y,
        speed,
        thickness,
        strength,
        maxRadius
      );
      return recycled;
    }
    return new RippleInfluence(
      x,
      y,
      speed,
      thickness,
      strength,
      maxRadius
    );
  };
  const recycleRipple = (ripple: RippleInfluence): void => {
    runtime.recycledRipples.push(ripple);
  };

  // Pipeline dependency closures + the params object are created once (not per frame):
  // every value they close over (buffer, runtime, params.resolvedConfig/influenceOptions,
  // params.engine.mouse -- a live reference Engine mutates in place, never reassigns --
  // inverseGap/columns/rows, maskWeightCache, effectsPipeline) only changes in resize(), which
  // reassigns the bindings read here and `pipelineParams.buffer`. Only `delta` genuinely varies
  // per frame, so it's written onto `pipelineParams`
  // right before each call instead of being captured by a freshly allocated closure.
  const prepareMaskWeightRecompute = (): boolean => maskWeightCache.prepareRecompute();
  const writeCellMaskWeights = (targetBuffer: PixelCellBuffer, index: number): void =>
    maskWeightCache.writeCellMaskWeights(targetBuffer, index);
  // Fuses the hover + breathing passes into one full-grid loop whenever it's safe to do so
  // (no active ripples -- see applyHoverAndBreathingPass's doc comment for why ripple
  // activity forces the unfused fallback), keeping the fused-vs-fallback decision in the
  // controller rather than update-pipeline.ts, matching this file's existing convention of
  // owning orchestration decisions.
  const applyHoverBreathingAndRipple = (): void => {
    if (runtime.activeRipples.length === 0) {
      applyHoverAndBreathingPass({
        buffer,
        runtime,
        hoverEffects: params.resolvedConfig.hoverEffects,
        hoverEnabled: !!params.influenceOptions.hover,
        breathing: params.resolvedConfig.breathing,
        mouse: params.engine.mouse
      });
      return;
    }

    applyHoverInteractionsPass({
      buffer,
      runtime,
      hoverEffects: params.resolvedConfig.hoverEffects,
      hoverEnabled: !!params.influenceOptions.hover,
      mouse: params.engine.mouse
    });
    applyReactiveRipplePass({
      buffer,
      runtime,
      rippleEnabled: !!params.influenceOptions.ripple,
      gap: effectiveGap,
      inverseGap,
      columns,
      rows,
      hoverEffects: params.resolvedConfig.hoverEffects,
      rippleEffects: params.resolvedConfig.rippleEffects,
      getCellIndex
    });
    applyBreathingSystem({
      buffer,
      breathing: params.resolvedConfig.breathing,
      mouse: params.engine.mouse,
      imageMaskWeightCache: runtime.imageMaskWeightCache,
      textMaskWeightCache: runtime.textMaskWeightCache,
      reactiveTime: runtime.reactiveTime
    });
  };
  // Reads pipelineParams.delta (set just before this runs each frame) rather than closing
  // over a `delta` parameter -- a closure created once here has no per-call `delta` binding
  // to capture, unlike the old per-frame closure it replaces.
  const advancePostEffects = (): void => effectsPipeline.update(pipelineParams.delta);
  const applyPostEffects = (): void => {
    effectsPipeline.apply(buffer);
  };

  const isStill = (hasActiveCells: boolean): boolean => {
    const { hoverEffects, breathing } = params.resolvedConfig;
    if (breathing.enabled && hasActiveCells) return false;
    const jitters =
      !!params.influenceOptions.hover && params.engine.mouse.inside && hoverEffects.mode === "reactive" &&
      hoverEffects.displace > 0 && hoverEffects.jitter > 0;
    return !jitters && effectsPipeline.isIdle(hasActiveCells);
  };
  const frameGate = createFrameGate({
    pointer: params.engine.mouse,
    getInfluencesVersion: () => influenceManager.getVersion(),
    isStill
  });

  const pipelineParams: Parameters<typeof runPixelGridUpdatePipeline>[0] = {
    delta: 0,
    buffer,
    expandEase: params.config.expandEase,
    runtime,
    influenceManager,
    maskState,
    getCellIndex,
    prepareMaskWeightRecompute,
    writeCellMaskWeights,
    applyHoverBreathingAndRipple,
    advancePostEffects,
    applyPostEffects,
    frameGate
  };

  return {
    update(delta: number): void {
      pipelineParams.delta = delta;
      runPixelGridUpdatePipeline(pipelineParams);
    },

    render(renderer: IRenderer, alpha: number): void {
      if (params.resolvedConfig.performance.viewportCulling) {
        const size = params.engine.getSize?.();
        if (size) {
          const padding = params.resolvedConfig.performance.cullingPadding;
          renderViewport.minX = -padding;
          renderViewport.minY = -padding;
          renderViewport.maxX = size.width + padding;
          renderViewport.maxY = size.height + padding;

          renderPixelCells(
            renderer,
            buffer,
            params.resolvedConfig.performance.minRenderableSize,
            renderViewport,
            alpha
          );
          return;
        }
      }

      renderPixelCells(
        renderer,
        buffer,
        params.resolvedConfig.performance.minRenderableSize,
        undefined,
        alpha
      );
    },

    triggerRipple(x: number, y: number): void {
      if (!params.influenceOptions.ripple) return;

      const maxRadius =
        params.resolvedConfig.rippleEffects.maxRadius ??
        Math.max(width, height) * 1.2;

      if (runtime.activeRipples.length >= maxRipples) {
        const oldest = runtime.activeRipples[0];
        if (oldest) {
          const lastIndex = runtime.activeRipples.length - 1;
          runtime.activeRipples[0] = runtime.activeRipples[lastIndex];
          runtime.activeRipples.length = lastIndex;
          influenceManager.remove(oldest);
          recycleRipple(oldest);
        }
      }

      const ripple = acquireRipple(
        x,
        y,
        params.resolvedConfig.rippleEffects.speed,
        params.resolvedConfig.rippleEffects.thickness,
        params.resolvedConfig.rippleEffects.strength,
        maxRadius
      );

      runtime.activeRipples.push(ripple);
      influenceManager.add(ripple);
    },

    resize(nextWidth: number, nextHeight: number): void {
      width = nextWidth;
      height = nextHeight;
      const previousSize = { columns, rows };
      gridDimensions = resolveGuardedGridDimensions(
        width,
        height,
        params.config.gap,
        params.resolvedConfig.performance.maxCellsCap
      );
      effectiveGap = gridDimensions.gap;
      inverseGap = 1 / effectiveGap;
      columns = gridDimensions.columns;
      rows = gridDimensions.rows;

      const previousBuffer = buffer;
      const map = createResizeMap(previousSize, { columns, rows });
      buffer = createCellBuffer(columns, rows, effectiveGap, params.config.colors, previousBuffer.colors);
      copySurvivingCells(previousBuffer, buffer, map);
      pipelineParams.buffer = buffer;

      runtime.activeMaskWeightCache = new Float32Array(buffer.count);
      runtime.imageMaskWeightCache = new Float32Array(buffer.count);
      runtime.textMaskWeightCache = new Float32Array(buffer.count);
      maskWeightCache = createMaskWeightCache();
      influenceManager.setGrid(effectiveGap, columns, rows);
      effectsPipeline.resize(buffer, map);

      const x = width * 0.5;
      const y = height * 0.5;
      for (const influence of organicInfluences) influence.setCenter(x, y);
      params.resolvedConfig.imageMasks.forEach((mask, i) => {
        imageMasks[i].influence.setCenter(mask.centerX ?? x, mask.centerY ?? y);
        imageMasks[i].influence.setGap(mask.gap ?? effectiveGap);
      });
      params.resolvedConfig.textMasks.forEach((mask, i) => {
        textMasks[i].influence.setCenter(mask.centerX ?? x, mask.centerY ?? y);
      });
      maskState.refreshTransition();
      frameGate.invalidate();
    },

    destroy(): void {
      runtime.activeRipples.length = 0;
      runtime.recycledRipples.length = 0;
      effectsPipeline.dispose();
      for (const mask of textMasks) mask.influence.dispose();
    },

    getCellBufferForDebug(): PixelCellBuffer {
      return buffer;
    },

    getDebugSnapshot(): {
      totalCells: number;
      activeCells: number;
      activeRipples: number;
      timeline: { playing: boolean; stepIndex: number };
    } {
      let activeCells = 0;
      for (let index = 0; index < buffer.count; index++) {
        if (buffer.targetSize[index] > 0.01) activeCells++;
      }

      return {
        totalCells: buffer.count,
        activeCells,
        activeRipples: runtime.activeRipples.length,
        timeline: {
          playing: maskState.isPlaying(),
          stepIndex: maskState.getCurrentStepIndex()
        }
      };
    },

    playMaskTimeline(): void {
      maskState.play();
    },

    pauseMaskTimeline(): void {
      maskState.pause();
    },

    resetMaskTimeline(): void {
      maskState.reset();
    },

    getMaskTimelineState(): { playing: boolean; stepIndex: number } {
      return {
        playing: maskState.isPlaying(),
        stepIndex: maskState.getCurrentStepIndex()
      };
    },

    getWarnings(): string[] {
      return gridDimensions.warnings;
    }
  };
}
