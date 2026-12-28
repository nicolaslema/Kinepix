import { PixelCellBuffer } from "../cell-buffer";
import { ResolvedPixelGridEffectsOptions } from "../../types";
import { PaletteCycleEffect } from "./palette-cycle-effect";
import { PixelDissolveEffect } from "./pixel-dissolve-effect";
import { ShockwaveBurstEffect } from "./shockwave-burst-effect";
import { WaveWobbleEffect } from "./wave-wobble-effect";
import { CursorSpotlightEffect } from "./cursor-spotlight-effect";
import { ChromaticBreathingEffect } from "./chromatic-breathing-effect";
import { ScanLineRevealEffect } from "./scan-line-reveal-effect";
import { MagneticTrailEffect } from "./magnetic-trail-effect";
import { GlitchRgbSplitEffect } from "./glitch-rgb-split-effect";
import { GravityFallApartEffect } from "./gravity-fall-apart-effect";
import { ConstellationConnectEffect } from "./constellation-connect-effect";
import { createCustomEffects, type CustomEffectsParams } from "./custom-effects";
import { PixelGridPostEffect } from "./types";
import type { CustomEffect } from "../../../custom-effect";

export interface PixelGridEffectsPipeline {
  update(delta: number): void;
  apply(buffer: PixelCellBuffer): void;
  resize(buffer: PixelCellBuffer, map: Int32Array): void;
  /** Applies new options. Effects that stay on keep their clocks and bursts. */
  setOptions(effects: ResolvedPixelGridEffectsOptions, buffer: PixelCellBuffer, customEffects?: readonly CustomEffect[]): void;
  /** Call when cells got new base colors. */
  configure(buffer: PixelCellBuffer): void;
  applyToTravelers(travelers: PixelCellBuffer): void;
  onLeave(index: number): void;
  onLand(buffer: PixelCellBuffer, index: number): void;
  isIdle(hasActiveCells: boolean): boolean;
  dispose(): void;
}

type Pointer = { x: number; y: number; inside: boolean; down: boolean };
type EffectName = keyof ResolvedPixelGridEffectsOptions;

interface CreatePixelGridEffectsPipelineParams {
  buffer: PixelCellBuffer;
  pointer: Pointer;
  effects: ResolvedPixelGridEffectsOptions;
  customEffects?: readonly CustomEffect[];
  getSize?: CustomEffectsParams["getSize"];
  onCustomEffectError?: CustomEffectsParams["onError"];
}

const factories: {
  [Name in EffectName]: (
    options: ResolvedPixelGridEffectsOptions[Name],
    buffer: PixelCellBuffer,
    pointer: Pointer
  ) => PixelGridPostEffect;
} = {
  dissolve: (options) => new PixelDissolveEffect(options),
  shockwaveBurst: (options, buffer, pointer) => new ShockwaveBurstEffect(options, buffer, pointer),
  paletteCycle: (options, buffer) => new PaletteCycleEffect(options, buffer),
  waveWobble: (options) => new WaveWobbleEffect(options),
  cursorSpotlight: (options, _buffer, pointer) => new CursorSpotlightEffect(options, pointer),
  chromaticBreathing: (options, buffer) => new ChromaticBreathingEffect(options, buffer),
  scanLineReveal: (options, buffer) => new ScanLineRevealEffect(options, buffer),
  magneticTrail: (options, _buffer, pointer) => new MagneticTrailEffect(options, pointer),
  glitchRgbSplit: (options, _buffer, pointer) => new GlitchRgbSplitEffect(options, pointer),
  gravityFallApart: (options, buffer) => new GravityFallApartEffect(options, buffer),
  constellationConnect: (options, _buffer, pointer) => new ConstellationConnectEffect(options, pointer)
};

const names = Object.keys(factories) as EffectName[];

export function createPixelGridEffectsPipeline(
  params: CreatePixelGridEffectsPipelineParams
): PixelGridEffectsPipeline {
  // Each effect reads its options object on every frame, so writing on it changes them live.
  const active = new Map<EffectName, { effect: PixelGridPostEffect; options: object }>();
  let pipelineEffects: PixelGridPostEffect[] = [];
  const custom = createCustomEffects({
    pointer: params.pointer,
    getSize: params.getSize ?? (() => ({ columns: 0, rows: 0 })),
    onError: params.onCustomEffectError ?? (() => {})
  });

  const setOne = <Name extends EffectName>(
    name: Name,
    next: ResolvedPixelGridEffectsOptions[Name],
    buffer: PixelCellBuffer
  ): void => {
    const current = active.get(name);
    if (!next.enabled) {
      current?.effect.dispose?.();
      active.delete(name);
    } else if (current) {
      Object.assign(current.options, next);
      current.effect.configure?.(buffer);
    } else {
      const options = { ...next };
      active.set(name, { options, effect: factories[name](options, buffer, params.pointer) });
    }
  };

  const setOptions = (
    effects: ResolvedPixelGridEffectsOptions,
    buffer: PixelCellBuffer,
    customEffects: readonly CustomEffect[] = []
  ): void => {
    for (const name of names) setOne(name, effects[name], buffer);
    pipelineEffects = [
      ...Array.from(active.values(), ({ effect }) => effect).sort((a, b) => a.order - b.order),
      ...custom.set(customEffects)
    ];
  };

  setOptions(params.effects, params.buffer, params.customEffects);

  return {
    setOptions,

    update(delta: number): void {
      for (const effect of pipelineEffects) effect.update(delta);
    },

    apply(buffer: PixelCellBuffer): void {
      buffer.colors.startFrame();
      for (const effect of pipelineEffects) effect.apply(buffer);
    },

    resize(buffer: PixelCellBuffer, map: Int32Array): void {
      for (const effect of pipelineEffects) effect.resize?.(buffer, map);
    },

    configure(buffer: PixelCellBuffer): void {
      for (const effect of pipelineEffects) effect.configure?.(buffer);
    },

    applyToTravelers(travelers: PixelCellBuffer): void {
      for (const effect of pipelineEffects) effect.applyToTravelers?.(travelers);
    },

    onLeave(index: number): void {
      for (const effect of pipelineEffects) effect.onLeave?.(index);
    },

    onLand(buffer: PixelCellBuffer, index: number): void {
      for (const effect of pipelineEffects) effect.onLand?.(buffer, index);
    },

    isIdle(hasActiveCells: boolean): boolean {
      return pipelineEffects.every((effect) => effect.isIdle?.(hasActiveCells) ?? false);
    },

    dispose(): void {
      for (const effect of pipelineEffects) effect.dispose?.();
    }
  };
}
