import { IRenderer, type EnginePointerSource } from "@kinepix/core";
import {
  copySurvivingCells,
  createCellBuffer,
  createResizeMap,
  PixelCellBuffer,
  recolorCells
} from "./cell-buffer";
import {
  PixelGridInfluenceOptions,
  PixelGridMaskErrorEvent,
  ResolvedPixelGridConfig
} from "../types";
import {
  createPixelGridRuntimeState
} from "./runtime-state";
import { createMaskStateMachine, MaskProgress, MaskStateMachine } from "./mask-state-machine";
import { applyBreathingSystem } from "./breathing-system";
import { PixelRenderViewport, renderPixelCells } from "./render-pass";
import { runPixelGridUpdatePipeline } from "./update-pipeline";
import { createFrameGate } from "./frame-gate";
import { BaseInfluences, setupBaseInfluences } from "./influence-setup";
import { DEFAULT_PIXEL_GRID_RUNTIME_TUNING } from "./runtime-tuning";
import { createMaskWeightCacheCoordinator } from "./mask-weight-cache";
import { resolveGuardedGridDimensions } from "./cell-count-guard";
import { createPixelGridEffectsPipeline } from "./effects/pipeline";
import {
  applyHoverToCell,
  applyHoverAndBreathingPass,
  applyHoverInteractionsPass,
  applyReactiveRipplePass
} from "./interaction-coordinator";

import { InfluenceManager } from "../../../influences/InfluenceManager";
import { RippleInfluence } from "../../../influences/RippleInfluence";
import { isEqual } from "../../../utils/is-equal";
import { PixelGridDrawer, PixelGridDrawFrame } from "../drawer";
import { breatheTravelers, TravelTransition } from "./travel";
import { createMaskSet } from "./mask-set";

export interface PixelGridRuntimeController {
  update(delta: number): void;
  render(renderer: IRenderer, alpha: number): void;
  /** Draws with it from the next frame, or with Canvas 2D if null. */
  setDrawer(drawer: PixelGridDrawer | null): void;
  triggerRipple(x: number, y: number): void;
  /** Rebuilds the grid in place: surviving cells, masks, ripples and timeline carry over. */
  resize(width: number, height: number): void;
  /** Applies new options in place: cells, ripples, noise clocks and the sequence carry on. */
  setOptions(resolvedConfig: ResolvedPixelGridConfig, influenceOptions: PixelGridInfluenceOptions): void;
  destroy(): void;
  getCellBufferForDebug(): PixelCellBuffer;
  getTravelForDebug(): TravelTransition | null;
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
  influenceOptions: PixelGridInfluenceOptions;
  resolvedConfig: ResolvedPixelGridConfig;
  onMaskError?: (event: PixelGridMaskErrorEvent) => void;
}

export function createPixelGridRuntimeController(
  params: CreatePixelGridRuntimeControllerParams
): PixelGridRuntimeController {
  let width = params.width;
  let height = params.height;
  let { resolvedConfig, influenceOptions } = params;

  let gridDimensions = resolveGuardedGridDimensions(
    width,
    height,
    resolvedConfig.gap,
    resolvedConfig.performance.maxCellsCap
  );
  let effectiveGap = gridDimensions.gap;
  let columns = gridDimensions.columns;
  let rows = gridDimensions.rows;
  let inverseGap = 1 / effectiveGap;
  const cacheSize = columns * rows;
  const runtime = createPixelGridRuntimeState(cacheSize);
  const getCellIndex = (x: number, y: number): number => x * rows + y;

  let buffer = createCellBuffer(columns, rows, effectiveGap, resolvedConfig.colors);

  const influenceManager = new InfluenceManager(
    effectiveGap,
    columns,
    rows,
    DEFAULT_PIXEL_GRID_RUNTIME_TUNING
  );

  const maskSet = createMaskSet({
    masks: resolvedConfig,
    place: { width, height, gap: effectiveGap },
    onMaskError: params.onMaskError,
    onTextRegenerate: () => maskState.refreshTransition()
  });

  const createMaskState = (resume?: MaskProgress): MaskStateMachine =>
    createMaskStateMachine({
      influenceManager,
      maskTimeline: resolvedConfig.maskTimeline,
      initialMask: resolvedConfig.initialMask,
      imageMasks: maskSet.imageMasks,
      textMasks: maskSet.textMasks,
      resume,
      createTravel: (from, to, durationMs, seed) => new TravelTransition({
        from, to, durationMs, seed,
        getGrid: () => ({ buffer, columns, rows }),
        events: {
          onLeave: (index) => effectsPipeline.onLeave(index),
          onLand: (index) => effectsPipeline.onLand(buffer, index)
        }
      })
    });
  let maskState = createMaskState();
  const createMaskWeightCache = () =>
    createMaskWeightCacheCoordinator({
      buffer,
      runtime,
      maskState,
      hoverEffects: resolvedConfig.hoverEffects,
      rippleEffects: resolvedConfig.rippleEffects,
      breathing: resolvedConfig.breathing,
      influenceOptions: influenceOptions
    });
  let maskWeightCache = createMaskWeightCache();
  let drawer: PixelGridDrawer | null = null;
  const drawFrame: PixelGridDrawFrame = { alpha: 1, minSize: 0, version: 0 };
  const renderViewport: PixelRenderViewport = {
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0
  };
  const effectsPipeline = createPixelGridEffectsPipeline({
    buffer,
    pointer: params.engine.mouse,
    effects: resolvedConfig.effects
  });

  const setupInfluences = (previous?: BaseInfluences): BaseInfluences => setupBaseInfluences({
    engine: params.engine,
    width,
    height,
    config: resolvedConfig,
    options: influenceOptions,
    hoverEffects: resolvedConfig.hoverEffects,
    organicNoise: resolvedConfig.organicNoise,
    organicNoiseLayers: resolvedConfig.organicNoiseLayers,
    influenceManager
  }, previous);
  let baseInfluences = setupInfluences();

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
  // every value they close over (buffer, runtime, resolvedConfig/influenceOptions,
  // params.engine.mouse -- a live reference Engine mutates in place, never reassigns --
  // inverseGap/columns/rows, maskWeightCache, effectsPipeline) only changes in resize() and setOptions(), which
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
        hoverEffects: resolvedConfig.hoverEffects,
        hoverEnabled: !!influenceOptions.hover,
        breathing: resolvedConfig.breathing,
        mouse: params.engine.mouse
      });
      return;
    }

    applyHoverInteractionsPass({
      buffer,
      runtime,
      hoverEffects: resolvedConfig.hoverEffects,
      hoverEnabled: !!influenceOptions.hover,
      mouse: params.engine.mouse
    });
    applyReactiveRipplePass({
      buffer,
      runtime,
      rippleEnabled: !!influenceOptions.ripple,
      gap: effectiveGap,
      inverseGap,
      columns,
      rows,
      hoverEffects: resolvedConfig.hoverEffects,
      rippleEffects: resolvedConfig.rippleEffects,
      getCellIndex
    });
    applyBreathingSystem({
      buffer,
      breathing: resolvedConfig.breathing,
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

  const placeTravelers = (): void => maskState.travel?.place((travelers) => {
    const { hoverEffects, breathing } = resolvedConfig;
    const applyReactive = !!influenceOptions.hover && params.engine.mouse.inside && hoverEffects.mode === "reactive";
    const applyMagnetic = !!influenceOptions.hover && params.engine.mouse.inside && hoverEffects.magnetic.enabled;
    if (applyReactive || applyMagnetic) {
      // They are part of the mask, so they are always in scope
      const context = {
        runtime, hoverEffects: { ...hoverEffects, interactionScope: "all" as const }, mouse: params.engine.mouse, applyReactive, applyMagnetic
      };
      for (let k = 0; k < travelers.count; k++) applyHoverToCell(travelers, k, context);
    }
    if (breathing.enabled && (breathing.affectText || breathing.affectImage)) {
      breatheTravelers(travelers, runtime.reactiveTime, breathing);
    }
    effectsPipeline.applyToTravelers(travelers);
  });

  const isStill = (hasActiveCells: boolean): boolean => {
    if (maskState.travel) return false;
    const { hoverEffects, breathing } = resolvedConfig;
    if (breathing.enabled && hasActiveCells) return false;
    const jitters =
      !!influenceOptions.hover && params.engine.mouse.inside && hoverEffects.mode === "reactive" &&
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
    expandEase: resolvedConfig.expandEase,
    runtime,
    influenceManager,
    maskState,
    getCellIndex,
    prepareMaskWeightRecompute,
    writeCellMaskWeights,
    applyHoverBreathingAndRipple,
    advancePostEffects,
    applyPostEffects,
    placeTravelers,
    frameGate
  };

  /** Recreates the cells for the current size and gap, keeping the state of those that survive. */
  const rebuildGrid = (): void => {
    const previousBuffer = buffer;
    const previousSize = { columns, rows, gap: effectiveGap };
    gridDimensions = resolveGuardedGridDimensions(
      width,
      height,
      resolvedConfig.gap,
      resolvedConfig.performance.maxCellsCap
    );
    ({ gap: effectiveGap, columns, rows } = gridDimensions);
    inverseGap = 1 / effectiveGap;

    const map = createResizeMap(previousSize, { columns, rows, gap: effectiveGap });
    buffer = createCellBuffer(columns, rows, effectiveGap, resolvedConfig.colors, previousBuffer.colors);
    copySurvivingCells(previousBuffer, buffer, map);
    pipelineParams.buffer = buffer;

    runtime.activeMaskWeightCache = new Float32Array(buffer.count);
    runtime.imageMaskWeightCache = new Float32Array(buffer.count);
    runtime.textMaskWeightCache = new Float32Array(buffer.count);
    maskWeightCache = createMaskWeightCache();
    influenceManager.setGrid(effectiveGap, columns, rows);
    effectsPipeline.resize(buffer, map);
    if (previousSize.gap !== effectiveGap) effectsPipeline.configure(buffer);
  };

  return {
    update(delta: number): void {
      pipelineParams.delta = delta;
      runPixelGridUpdatePipeline(pipelineParams);
    },

    render(renderer: IRenderer, alpha: number): void {
      const { viewportCulling, cullingPadding, minRenderableSize } = resolvedConfig.performance;
      const { travel } = maskState;
      const layers = travel && travel.travelers.count > 0 ? [buffer, travel.travelers] : [buffer];
      if (drawer) {
        drawFrame.alpha = alpha;
        drawFrame.minSize = minRenderableSize;
        drawFrame.version = runtime.version;
        if (drawer.draw(renderer.getContext(), layers, drawFrame)) return;
      }

      const size = viewportCulling ? params.engine.getSize?.() : undefined;
      if (size) {
        renderViewport.minX = -cullingPadding;
        renderViewport.minY = -cullingPadding;
        renderViewport.maxX = size.width + cullingPadding;
        renderViewport.maxY = size.height + cullingPadding;
      }
      for (const layer of layers) {
        renderPixelCells(renderer, layer, minRenderableSize, size ? renderViewport : undefined, alpha);
      }
    },

    setDrawer(next: PixelGridDrawer | null): void {
      if (next === drawer) return;
      drawer?.dispose?.();
      drawer = next;
    },

    triggerRipple(x: number, y: number): void {
      if (!influenceOptions.ripple) return;

      const maxRadius =
        resolvedConfig.rippleEffects.maxRadius ??
        Math.max(width, height) * 1.2;

      const maxRipples = Math.min(
        resolvedConfig.rippleEffects.maxRipples,
        resolvedConfig.performance.maxRipplesCap
      );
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
        resolvedConfig.rippleEffects.speed,
        resolvedConfig.rippleEffects.thickness,
        resolvedConfig.rippleEffects.strength,
        maxRadius
      );

      runtime.activeRipples.push(ripple);
      influenceManager.add(ripple);
    },

    resize(nextWidth: number, nextHeight: number): void {
      width = nextWidth;
      height = nextHeight;
      rebuildGrid();
      const x = width * 0.5;
      const y = height * 0.5;
      for (const noise of baseInfluences.noises) noise?.setCenter(x, y);
      maskSet.setPlace({ width, height, gap: effectiveGap });
      maskState.refreshTransition();
      runtime.version++;
      frameGate.invalidate();
    },

    setOptions(nextConfig: ResolvedPixelGridConfig, nextInfluenceOptions: PixelGridInfluenceOptions): void {
      const previous = resolvedConfig;
      resolvedConfig = nextConfig;
      influenceOptions = nextInfluenceOptions;

      if (!isEqual(previous.colors, resolvedConfig.colors)) {
        recolorCells(buffer, previous.colors, resolvedConfig.colors);
      }
      const capChanged = previous.performance.maxCellsCap !== resolvedConfig.performance.maxCellsCap;
      if (previous.gap !== resolvedConfig.gap || capChanged) rebuildGrid();
      pipelineParams.expandEase = resolvedConfig.expandEase;
      effectsPipeline.setOptions(resolvedConfig.effects, buffer);
      baseInfluences = setupInfluences(baseInfluences);

      const { maskTimeline } = resolvedConfig;
      const masksReplaced = maskSet.setMasks(resolvedConfig, { width, height, gap: effectiveGap });
      if (
        masksReplaced || previous.initialMask !== resolvedConfig.initialMask ||
        !isEqual(previous.maskTimeline, maskTimeline)
      ) {
        const progress = maskState.getProgress();
        maskState.dispose();
        const startsAgain =
          previous.maskTimeline.enabled !== maskTimeline.enabled ||
          previous.maskTimeline.initialStep !== maskTimeline.initialStep;
        if (previous.maskTimeline.autoplay !== maskTimeline.autoplay) progress.playing = maskTimeline.autoplay;
        maskState = createMaskState(startsAgain ? { ...progress, stepIndex: -1 } : progress);
        pipelineParams.maskState = maskState;
      } else {
        maskState.refreshTransition();
      }

      runtime.activeMaskWeightCache.fill(0);
      runtime.imageMaskWeightCache.fill(0);
      runtime.textMaskWeightCache.fill(0);
      maskWeightCache = createMaskWeightCache();
      runtime.version++;
      frameGate.invalidate();
    },

    destroy(): void {
      runtime.activeRipples.length = 0;
      runtime.recycledRipples.length = 0;
      effectsPipeline.dispose();
      maskSet.dispose();
      drawer?.dispose?.();
      drawer = null;
    },

    getTravelForDebug(): TravelTransition | null {
      return maskState.travel;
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
      activeCells += maskState.travel?.travelers.size.reduce((sum, size) => sum + (size > 0.01 ? 1 : 0), 0) ?? 0;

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
