import type {
  HoverEffectsOptions,
  MaskTimelineItemOptions,
  MaskTimelineStepOptions,
  OrganicNoiseOptions,
  PixelGridConfig,
  PixelGridEffectsOptions,
  PixelGridImageMaskConfig,
  PixelGridInfluenceOptions,
  PixelGridTextMaskConfig
} from "@kinepix/effects";
import { isPlainObject, merge } from "./internal/data";
import { BASE, PRESETS, STATES, THEMES } from "./looks";
import type { EffectProps, ImageOptions, PixelGridStep, PixelGridTheme, SequenceOptions, TextOptions, Toggle, PixelGridOptions } from "./types";

export interface PixelGridSetup {
  config: PixelGridConfig;
  influenceOptions: Required<PixelGridInfluenceOptions>;
}

/** Texts and images take this share of the canvas when they have no size of their own. */
const DEFAULT_FIT = 0.8;
/** Bolder and sharper than the defaults of the library, so that short texts read well at any size. */
const TEXT_STYLE: PixelGridTextMaskConfig = { fontWeight: 900, strength: 1.6, blurRadius: 1 };
const EFFECTS: Record<keyof Required<PixelGridEffectsOptions>, true> = {
  paletteCycle: true, dissolve: true, shockwaveBurst: true, waveWobble: true, cursorSpotlight: true, chromaticBreathing: true,
  scanLineReveal: true, magneticTrail: true, glitchRgbSplit: true, gravityFallApart: true, constellationConnect: true
};
/** Hover options that only do something in reactive mode. */
const REACTIVE = ["interactionScope", "deactivate", "displace", "jitter", "tintPalette"] as const;

function toEnabled<Options extends object>(value: Toggle<Options> | undefined): (Options & { enabled: boolean }) | undefined {
  if (value === undefined || value === null) return undefined;
  return (isPlainObject(value) ? { ...value, enabled: true } : { enabled: Boolean(value) }) as Options & { enabled: boolean };
}

const toObject = <Options extends object>(value: Toggle<Options> | undefined): Options | undefined =>
  isPlainObject(value) ? (value as Options) : undefined;

function toText(value: string | TextOptions): PixelGridTextMaskConfig {
  const options = typeof value === "string" ? { text: value } : value;
  const sized = options.fit !== undefined || options.font !== undefined || options.fontSize !== undefined;
  return { ...TEXT_STYLE, ...options, ...(sized ? {} : { fit: DEFAULT_FIT }) };
}

function toImage(value: string | ImageOptions): PixelGridImageMaskConfig {
  const options = typeof value === "string" ? { src: value } : value;
  return options.fit !== undefined || options.scale !== undefined ? options : { ...options, fit: DEFAULT_FIT };
}

function toTimeline(steps: PixelGridStep[], autoplay = true, loop = true): PixelGridConfig["maskTimeline"] {
  const items: MaskTimelineItemOptions[] = [];
  const timelineSteps: MaskTimelineStepOptions[] = [];
  steps.forEach(({ text, image, holdMs, transition, durationMs, blend }, i) => {
    const masks: NonNullable<MaskTimelineStepOptions["masks"]> = [];
    if (text) {
      items.push({ ...toText(text), type: "text", id: `text-${i + 1}` });
      masks.push({ mask: "text", assetId: `text-${i + 1}` });
    }
    if (image) {
      items.push({ ...toImage(image), type: "image", id: `image-${i + 1}` });
      masks.push({ mask: "image", assetId: `image-${i + 1}` });
    }
    if (masks.length === 0) return;
    if (masks.length === 2 && blend) masks[1].blendMode = blend;
    timelineSteps.push({
      ...(masks.length === 1 ? masks[0] : { masks }),
      holdMs: holdMs ?? 2500,
      transition: { mode: transition ?? "morph", durationMs: durationMs ?? 1200 }
    });
  });
  return timelineSteps.length ? { enabled: true, autoplay, loop, items, steps: timelineSteps } : undefined;
}

function toMasks({ text, image, sequence }: PixelGridOptions): Partial<PixelGridConfig> {
  const { steps, autoplay, loop, progress }: SequenceOptions = Array.isArray(sequence) ? { steps: sequence } : (sequence ?? { steps: [] });
  if (steps?.length) return { maskTimeline: toTimeline(steps, progress === undefined && autoplay, loop) };
  if (text && image) return { maskTimeline: toTimeline([{ text, image }], false, false) };
  if (text) return { textMask: toText(text), initialMask: "text" };
  if (image) return { imageMask: toImage(image), initialMask: "image" };
  return {};
}

function toNoise(noise: PixelGridOptions["noise"]): Partial<PixelGridConfig> {
  // Without a radius it covers the canvas, instead of a small circle in the middle
  const cover = (layer: OrganicNoiseOptions): OrganicNoiseOptions =>
    layer.falloff === undefined && layer.radius === undefined ? { ...layer, falloff: "none" } : layer;
  if (Array.isArray(noise)) return { organicNoise: { enabled: false }, organicNoises: noise.map(cover) };
  const layer = toEnabled(noise);
  return layer ? { organicNoise: layer.enabled ? cover(layer) : layer } : {};
}

function toTheme(theme: PixelGridOptions["theme"], systemIsDark: boolean): Partial<PixelGridConfig> {
  if (!theme) return {};
  const { colors, background, hoverTint, rippleTint }: PixelGridTheme =
    typeof theme === "object" ? theme : THEMES[theme === "system" ? (systemIsDark ? "dark" : "light") : theme] ?? {};
  return {
    colors,
    canvasBackground: background,
    hoverEffects: { tintPalette: hoverTint },
    rippleEffects: { tintPalette: rippleTint }
  };
}

/**
 * Turns the options of `PixelGrid` into the ones of `PixelGridEffect`. Layers, from weakest to
 * strongest: preset, theme, the options themselves, and state.
 */
export function resolvePixelGridOptions(options: PixelGridOptions, systemIsDark = false): PixelGridSetup {
  const { hover, ripple, magnetic, breathing, state } = options;
  const hoverOptions: HoverEffectsOptions = { ...toObject(hover), magnetic: toEnabled(magnetic) };
  const { trigger: _trigger, reactive, ...rippleOptions } = toObject(ripple) ?? {};
  const effects = Object.fromEntries(
    Object.keys(EFFECTS).map((name) => [name, toEnabled(options[name as keyof EffectProps] as Toggle<object> | undefined)])
  ) as PixelGridEffectsOptions;
  const masks = toMasks(options);

  const config = merge<PixelGridConfig>(
    BASE,
    { canvasBackground: null },
    options.preset ? PRESETS[options.preset] : undefined,
    toTheme(options.theme, systemIsDark),
    {
      colors: options.colors,
      canvasBackground: options.background,
      gap: options.gap,
      expandEase: options.expandEase,
      breathSpeed: options.breathSpeed,
      hoverEffects: hoverOptions,
      rippleEffects: { ...rippleOptions, enabled: reactive },
      breathing: toEnabled(breathing),
      depth: toEnabled(options.depth),
      effects,
      customEffects: options.effects,
      performance: options.performance
    },
    toNoise(options.noise),
    masks,
    state ? STATES[state] : undefined
  ) as PixelGridConfig;

  // The library ignores these options in classic mode, and by default only reacts inside a mask
  const resolvedHover = config.hoverEffects ?? {};
  if (!resolvedHover.mode && REACTIVE.some((name) => hoverOptions[name] !== undefined)) resolvedHover.mode = "reactive";
  if (!resolvedHover.interactionScope && Object.keys(masks).length === 0) resolvedHover.interactionScope = "all";
  config.hoverEffects = resolvedHover;

  const influenceOptions = { hover: hover !== false, ripple: ripple !== false, organic: false };
  config.respectReducedMotion = options.reducedMotion !== "never";
  if (options.reducedMotion === "always") {
    influenceOptions.ripple = false;
    config.breathing = { ...config.breathing, enabled: false };
    config.depth = { ...config.depth, tilt: 0, sway: 0 };
    for (const step of config.maskTimeline?.steps ?? []) {
      if (step.transition?.mode === "travel") step.transition.mode = "fade";
    }
    config.hoverEffects = { ...resolvedHover, jitter: 0, magnetic: { ...resolvedHover.magnetic, enabled: false } };
  }
  return { config, influenceOptions };
}
