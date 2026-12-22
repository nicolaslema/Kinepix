import type { MaskTimelineItemOptions, MaskTimelineStepOptions, PixelGridConfig, PixelGridImageMaskConfig, PixelGridInfluenceOptions, PixelGridTextMaskConfig } from "@kinepix/effects";
import type { PixelGridCanvasProps } from "@kinepix/react";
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

export type GridProps = Pick<PixelGridCanvasProps, "preset" | "rippleTrigger" | "scrollReactive" | "sectionTransition" | "themeSync" | "statePreset" | "debugHud" | "quality" | "devicePixelRatio"> & {
  gridConfig: Partial<PixelGridConfig>;
  influenceOptions?: PixelGridInfluenceOptions;
};

const REFERENCE_WIDTH = 960;

/** Turns the changed options into props of `PixelGridCanvas`. Defaults are left to the library. */
export function buildGrid(input: Values, width = REFERENCE_WIDTH): GridProps {
  const values = cleanValues("grid", input);
  const get = (path: string) => readValue("grid", values, path);
  const gridConfig = collect(values, "grid") as Partial<PixelGridConfig>;
  if (get("layer.enabled")) gridConfig.organicNoises = [{ ...collect(values, "layer"), enabled: true }];

  const kind = get("mask.kind");
  if (kind !== "none") {
    // In steps, so that small changes of width do not create the effect again
    const fit = get("mask.fit") ? Math.max(0.2, Math.min(1.6, Math.round((width / REFERENCE_WIDTH) * 20) / 20)) : 1;
    const text = (content: string): PixelGridTextMaskConfig => ({
      ...collect(values, "mask.text"), text: content, fontSize: Math.round(Number(get("mask.text.fontSize")) * fit)
    });
    const image = (id: string): PixelGridImageMaskConfig => {
      const { src, norm } = findImage(id);
      return { ...collect(values, "mask.image"), src, scale: Number((Number(get("mask.image.scale")) * fit * norm).toFixed(3)) };
    };
    if (kind === "text") Object.assign(gridConfig, { textMask: text(String(get("mask.text.text"))), initialMask: "text" });
    if (kind === "image") Object.assign(gridConfig, { imageMask: image(String(get("mask.image.src"))), initialMask: "image" });
    if (kind === "sequence") {
      const items: MaskTimelineItemOptions[] = [];
      const steps = (get("mask.sequence.steps") as SequenceStep[]).map((step, i): MaskTimelineStepOptions => {
        const masks = [];
        if (step.type !== "image") {
          items.push({ type: "text", id: `texto-${i + 1}`, ...text(step.text || " ") });
          masks.push({ assetId: `texto-${i + 1}`, mask: "text" as const });
        }
        if (step.type !== "text") {
          items.push({ type: "image", id: `imagen-${i + 1}`, ...image(step.image) });
          masks.push({ assetId: `imagen-${i + 1}`, mask: "image" as const });
        }
        const timing = { holdMs: step.holdMs, transition: { mode: step.mode, durationMs: step.durationMs } };
        if (masks.length === 1) return { ...masks[0], ...timing };
        return { masks: masks.map((mask, j) => (j === 0 && step.blend !== "max" ? { ...mask, blendMode: step.blend } : mask)), ...timing };
      });
      gridConfig.maskTimeline = {
        enabled: true, autoplay: Boolean(get("mask.sequence.autoplay")), loop: Boolean(get("mask.sequence.loop")), items, steps
      };
    }
  }

  const { devicePixelRatio, ...canvas } = collect(values, "canvas");
  const influence = collect(values, "influence") as PixelGridInfluenceOptions;
  return {
    ...(collect(values, "react") as Partial<GridProps>),
    ...(canvas as Partial<GridProps>),
    ...(devicePixelRatio ? { devicePixelRatio: Number(devicePixelRatio) } : {}),
    gridConfig,
    ...(Object.keys(influence).length ? { influenceOptions: { hover: true, ripple: true, organic: false, ...influence } } : {})
  };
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
