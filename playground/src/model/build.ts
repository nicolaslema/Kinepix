import type { ImageOptions, PixelGridProps, PixelGridStep, TextOptions } from "@kinepix/react";
import type { UsePixelFieldOptions } from "@kinepix/gpu/react";
import { fieldGroups } from "./field-options";
import { gridGroups } from "./grid-options";
import { findImage } from "./images";
import { getShape } from "./shapes";
import { optionsOf, sameValue, type Engine, type Option, type SequenceStep, type ShapeEntry, type Value, type Values } from "./schema";

export const groupsFor = (engine: Engine) => (engine === "grid" ? gridGroups : fieldGroups);

const optionIndex: Record<Engine, Map<string, Option>> = {
  grid: new Map(optionsOf(gridGroups).map((option) => [option.path, option])),
  field: new Map(optionsOf(fieldGroups).map((option) => [option.path, option]))
};
export const findOption = (engine: Engine, path: string): Option | undefined => optionIndex[engine].get(path);

export const readValue = (engine: Engine, values: Values, path: string): Value => {
  const value = values[path] ?? findOption(engine, path)?.default;
  if (value === undefined) throw new Error(`Unknown option "${path}"`);
  return value;
};

/** Drops unknown options and those equal to their default. */
export function cleanValues(engine: Engine, values: Values): Values {
  return Object.fromEntries(
    Object.entries(values).filter(([path, value]) => {
      const option = findOption(engine, path);
      return option && typeof value === typeof option.default && Array.isArray(value) === Array.isArray(option.default) && !sameValue(value, option.default);
    })
  );
}

type Tree = Record<string, unknown>;

function collect(values: Values, prefix: string): Tree {
  const tree: Tree = {};
  for (const [path, value] of Object.entries(values)) {
    if (!path.startsWith(`${prefix}.`)) continue;
    const keys = path.slice(prefix.length + 1).split(".");
    let node = tree;
    for (const key of keys.slice(0, -1)) node = (node[key] ??= {}) as Tree;
    node[keys[keys.length - 1]] = value;
  }
  return tree;
}

/** They scale with the drawing even without a px unit. */
const SCALED = new Set(["mask.image.scale", "grid.rippleEffects.speed", "grid.effects.scanLineReveal.speed", "grid.effects.shockwaveBurst.speed"]);
const INVERSE = new Set(["grid.organicNoise.scale", "layer.scale", "grid.effects.waveWobble.frequency"]);

/** The same drawing at another size: everything measured in pixels shrinks or grows together. */
export function zoomGrid(values: Values, zoom: number): Values {
  const next = { ...values };
  for (const option of optionsOf(gridGroups)) {
    if (option.type !== "range") continue;
    const value = Number(values[option.path] ?? option.default);
    if (option.unit === "px" || SCALED.has(option.path)) next[option.path] = value * zoom;
    else if (INVERSE.has(option.path)) next[option.path] = value / zoom;
  }
  return next;
}

const isOn = (tree: Tree, key: string): boolean => (tree[key] as Tree | undefined)?.enabled === true;
/** `true` when nothing changed but the switch, which is the shortest way to write it. */
const toggled = (options: Tree): true | Tree => {
  const { enabled: _enabled, ...rest } = options;
  return Object.keys(rest).length ? rest : true;
};

/** Turns the changed options into props of `PixelGrid`. Defaults are left to the library. */
export function buildGrid(input: Values): PixelGridProps {
  const values = cleanValues("grid", input);
  const get = (path: string) => readValue("grid", values, path);
  const { canvasBackground, hoverEffects = {}, rippleEffects = {}, breathing, depth, organicNoise, effects = {}, respectReducedMotion, ...base } =
    collect(values, "grid") as Record<string, Tree | undefined>;
  const { preset, rippleTrigger, scrollRipples, appear, theme, state, debug } = collect(values, "react") as Record<string, Tree | undefined>;
  const props: Tree = { ...(preset ? { preset } : {}), ...base, background: canvasBackground ?? get("grid.canvasBackground") };
  if (theme?.enabled) {
    props.theme = get("react.theme.value");
    if (!canvasBackground) delete props.background;
  }
  if (state?.enabled) props.state = get("react.state.value");

  const { magnetic, ...hover } = hoverEffects as Record<string, Tree | undefined>;
  // Written out, because PixelGrid chooses it by itself when there is no mask
  if (hover.mode) hover.interactionScope = get("grid.hoverEffects.interactionScope") as unknown as Tree;
  if (!get("influence.hover")) props.hover = false;
  else if (Object.keys(hover).length) props.hover = hover;
  if (magnetic?.enabled) props.magnetic = toggled(magnetic);

  const { enabled: reactive, ...ripple } = rippleEffects as Record<string, unknown>;
  if (reactive === false) ripple.reactive = false;
  if (rippleTrigger) ripple.trigger = rippleTrigger;
  if (!get("influence.ripple")) props.ripple = false;
  else if (Object.keys(ripple).length) props.ripple = ripple;

  if (breathing?.enabled) props.breathing = toggled(breathing);
  if (depth?.enabled) props.depth = toggled(depth);
  const noises = [
    ...(organicNoise?.enabled ? [{ ...organicNoise, falloff: get("grid.organicNoise.falloff") }] : []),
    ...(get("layer.enabled") ? [{ ...collect(values, "layer"), falloff: get("layer.falloff") }] : [])
  ].map((noise: Tree) => toggled(noise));
  if (noises.length) props.noise = noises.length === 1 ? noises[0] : noises;
  for (const [name, options] of Object.entries(effects)) if (isOn(effects, name)) props[name] = toggled(options as Tree);
  if (respectReducedMotion !== undefined) props.reducedMotion = "never";
  if (scrollRipples?.enabled) props.scrollRipples = toggled(scrollRipples);
  if (appear?.enabled) props.appear = toggled(appear);
  if (debug?.enabled) props.debug = debug.position ?? true;

  const fits = Boolean(get("mask.fit"));
  const share = Number(get("mask.share"));
  const text = (content: string): TextOptions => {
    const { fontSize: _fontSize, ...style } = collect(values, "mask.text");
    const size = fits ? (share === 0.8 ? {} : { fit: share }) : { fontSize: Number(get("mask.text.fontSize")) };
    return { ...style, text: content, ...size };
  };
  const image = (id: string): ImageOptions => {
    const { src, norm } = findImage(id);
    const { scale: _scale, src: _src, ...style } = collect(values, "mask.image");
    const size = fits ? (share === 0.8 ? {} : { fit: share }) : { scale: Number((Number(get("mask.image.scale")) * norm).toFixed(3)) };
    return { ...style, src, ...size };
  };
  const kind = get("mask.kind");
  if (kind === "text") props.text = text(String(get("mask.text.text")));
  if (kind === "image") props.image = image(String(get("mask.image.src")));
  if (kind === "sequence") {
    const steps = (get("mask.sequence.steps") as SequenceStep[]).map((step): PixelGridStep => ({
      ...(step.type !== "image" ? { text: text(step.text || " ") } : {}),
      ...(step.type !== "text" ? { image: image(step.image) } : {}),
      holdMs: step.holdMs,
      transition: step.mode,
      durationMs: step.durationMs,
      ...(step.type === "both" && step.blend !== "max" ? { blend: step.blend } : {})
    }));
    const autoplay = Boolean(get("mask.sequence.autoplay"));
    const loop = Boolean(get("mask.sequence.loop"));
    props.sequence = autoplay && loop ? steps : { steps, autoplay, loop };
  }

  const { quality, maxPixelRatio, legibleText } = collect(values, "canvas");
  if (legibleText === false) props.legibleText = false;
  if (quality) props.quality = quality;
  if (maxPixelRatio) props.maxPixelRatio = Number(maxPixelRatio);
  if (get("stage.drawer") === "canvas2d") props.drawing = "canvas2d";
  return props as PixelGridProps;
}

export function buildField(input: Values): UsePixelFieldOptions {
  const values = cleanValues("field", input);
  const get = (path: string) => readValue("field", values, path);
  const style = {
    palette: get("shapes.palette") as string[],
    textDepth: Number(get("shapes.textDepth")),
    stars: Boolean(get("shapes.stars"))
  };
  const list = get("shapes.list") as ShapeEntry[];
  return {
    ...(collect(values, "field") as Partial<UsePixelFieldOptions>),
    shapes: (list.length ? list : [{ kind: "sphere" }]).map((entry) => getShape(entry, style))
  };
}
