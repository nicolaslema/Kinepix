import { Canvas2DRenderer, Engine } from "@kinepix/core";
import { PixelGridEffect } from "@kinepix/effects";
import { createGridDrawer, type GridDrawer } from "@kinepix/gpu";
import type { PixelGridHandle } from "./handle";
import { appearOnScreen } from "./internal/appear";
import { addBackdrop } from "./internal/backdrop";
import { isEqual } from "./internal/data";
import { followPointer, onTrigger } from "./internal/pointer";
import { sendScrollRipples } from "./internal/scroll-ripples";
import { watchMedia, watchPixelRatio } from "./internal/watch";
import { getGridLabel } from "./label";
import { getLegibleGap } from "./legible-gap";
import { resolvePixelGridOptions } from "./resolve";
import type { PixelGridOptions, PixelGridProgress } from "./types";

export interface PixelGridInstance extends PixelGridHandle {
  /**
   * Applies new options to the same grid. They replace the previous ones: what is missing goes
   * back to its default. Cells, ripples and the sequence carry on. `quality` cannot change.
   */
  setOptions(options: PixelGridOptions): void;
  /** Stops everything and leaves the page as it was. */
  destroy(): void;
}

/**
 * Starts an interactive grid of pixels on a canvas, or behind the content of any other element.
 * It takes care of the size, the pixel density, the pointer, and of stopping off screen.
 */
export function createPixelGrid(target: HTMLElement, options: PixelGridOptions = {}): PixelGridInstance {
  if (typeof target?.appendChild !== "function") {
    throw new Error("createPixelGrid needs a canvas or another element. Is it already in the page?");
  }
  if (isCanvas(target)) return startGrid(target, options);
  const backdrop = addBackdrop(target);
  try {
    return startGrid(backdrop.canvas, options, backdrop.remove);
  } catch (error) {
    backdrop.remove();
    throw error;
  }
}

const readProgress = (source: PixelGridProgress): number =>
  typeof source === "function" ? source() : typeof source === "object" ? source.current : source;

const DESCRIPTION = ["role", "aria-label", "aria-hidden"];

const isCanvas = (element: HTMLElement): element is HTMLCanvasElement => "getContext" in element;

const PROGRESS_TASK = "kinepix-progress";

function describeCanvas(canvas: HTMLCanvasElement, label: string): () => void {
  const attributes = label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" };
  for (const [name, value] of Object.entries(attributes)) canvas.setAttribute(name, value);
  return () => {
    for (const name of Object.keys(attributes)) canvas.removeAttribute(name);
  };
}

function startGrid(canvas: HTMLCanvasElement, initial: PixelGridOptions, onDestroy?: () => void): PixelGridInstance {
  let options = initial;
  const isDescribed = !onDestroy && DESCRIPTION.some((name) => canvas.hasAttribute(name));
  let destroyed = false;
  let started = true;
  let inView = true;
  // Kept, because reading it from the canvas on every change could make the page compute its layout
  let [width, height] = [canvas.clientWidth, canvas.clientHeight];
  let drawer: GridDrawer | null = null;

  const dark = watchMedia("(prefers-color-scheme: dark)", () => apply());
  const reduced = watchMedia("(prefers-reduced-motion: reduce)", () => apply());
  const stops: Array<() => void> = [dark.stop, reduced.stop];
  const resolve = () => {
    const setup = resolvePixelGridOptions(options, dark.matches);
    if (options.legibleText !== false) setup.config.gap = getLegibleGap(setup.config, width, height);
    return { ...setup, reducedMotion: options.reducedMotion === "always" || (options.reducedMotion !== "never" && reduced.matches) };
  };
  const getPixelRatio = (): number => Math.min(options.maxPixelRatio ?? 2, window.devicePixelRatio || 1);

  let applied = resolve();
  let engine: Engine;
  let effect: PixelGridEffect;
  try {
    engine = new Engine({
      canvas, width, height, quality: options.quality, devicePixelRatio: getPixelRatio(), clearColor: null,
      rendererFactory: (element) => new Canvas2DRenderer(element, { setStyle: false })
    });
    effect = new PixelGridEffect(engine, width, height, applied.config, applied.influenceOptions, {
      onMaskError: ({ src, reason }) => options.onError?.(new Error(`Image "${src}": ${reason}`)),
      onMaskStep: (step) => options.onStep?.(step),
      onEffectError({ name, error }) {
        if (options.onError) options.onError(new Error(`Effect "${name}": ${error.message}`));
        else console.error(`[kinepix] The effect "${name}" failed and is off.`, error);
      }
    });
    engine.addEntity(effect);
  } catch (error) {
    for (const stop of stops) stop();
    throw error;
  }

  const sync = (): void => {
    if (started && inView && !destroyed) engine.start();
    else engine.stop();
  };
  const resize = (): void => {
    [width, height] = [canvas.clientWidth, canvas.clientHeight];
    effect.resize(width, height);
    applySetup(); // the gap can depend on the size
    engine.resize(width, height, getPixelRatio());
    engine.redraw(); // resizing clears the canvas, and the next frame comes after painting
  };

  const grid: PixelGridInstance = {
    engine,
    effect,
    ripple(point) {
      const [x, y] = point ?? [width / 2, height / 2];
      effect.triggerRipple(x, y);
    },
    play: () => effect.playMaskTimeline(),
    pause: () => effect.pauseMaskTimeline(),
    restart: () => effect.resetMaskTimeline(),
    goTo: (step, how) => effect.goToMaskStep(step, how),
    getStep: () => effect.getMaskTimelineState().stepIndex,
    start() {
      started = true;
      sync();
    },
    stop() {
      started = false;
      sync();
    },
    getStats() {
      const { totalCells, activeCells, activeRipples } = effect.getDebugSnapshot();
      return {
        cells: totalCells,
        active: activeCells,
        ripples: activeRipples,
        fps: engine.isRunning() ? engine.getFPS() : 0,
        drawing: drawer?.getBackend() ?? "canvas2d"
      };
    },
    setOptions(next) {
      if (destroyed) return;
      options = next;
      apply();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const stop of stops) stop();
      for (const { stop } of features.values()) stop?.();
      engine.destroy();
      onDestroy?.();
    }
  };

  // What an option turns on and off by itself, restarted only when its values change
  const features = new Map<string, { values: unknown; stop: (() => void) | void }>();
  const use = (name: string, values: unknown, start: () => (() => void) | void): void => {
    const current = features.get(name);
    if (current && isEqual(current.values, values)) return;
    current?.stop?.();
    features.set(name, { values, stop: start() });
  };

  function applySetup(): void {
    const next = resolve();
    if (isEqual(applied, next)) return;
    applied = next;
    effect.setOptions(next.config, next.influenceOptions);
  }

  /** Brings the grid to the current options. They are often written inline: only what changed is applied. */
  function apply(): void {
    applySetup();
    const { reducedMotion } = applied;
    const { drawing = "auto", maxPixelRatio = 2, pointer = true, ripple, scrollRipples, appear } = options;
    const trigger = ripple === false ? "none" : ((typeof ripple === "object" ? ripple.trigger : undefined) ?? "click");

    use("drawing", drawing, () => {
      drawer = drawing === "auto" ? createGridDrawer() : null;
      effect.setDrawer(drawer);
    });
    const isFirst = !features.has("density");
    use("density", maxPixelRatio, () => { if (!isFirst) resize(); });
    const progress = Array.isArray(options.sequence) ? undefined : options.sequence?.progress;
    use("progress", progress !== undefined, () => {
      if (progress === undefined) return undefined;
      const follow = (): void => {
        const source = Array.isArray(options.sequence) ? undefined : options.sequence?.progress;
        if (source !== undefined) effect.seekMaskTimeline(readProgress(source));
      };
      engine.getScheduler().add(PROGRESS_TASK, follow, { phase: "preUpdate" });
      return () => engine.getScheduler().remove(PROGRESS_TASK);
    });
    const label = getGridLabel(options);
    if (!isDescribed) use("label", label, () => describeCanvas(canvas, label));
    use("pointer", pointer, () => (pointer ? followPointer(canvas, (state) => engine.getInput().setPointer(state)) : undefined));
    use("ripple", trigger, () => (trigger === "none" ? undefined : onTrigger(canvas, trigger, (point) => {
      grid.ripple(point);
      options.onRipple?.(point);
    })));
    use("scroll", scrollRipples, () => (scrollRipples ? sendScrollRipples(canvas, grid, scrollRipples === true ? {} : scrollRipples) : undefined));
    use("appear", [appear, reducedMotion], () =>
      (appear ? appearOnScreen(canvas, grid, appear === true ? {} : appear, reducedMotion) : undefined));
  }

  if (typeof ResizeObserver !== "undefined") {
    let warned = false;
    const observer = new ResizeObserver(() => {
      resize();
      if (warned || canvas.clientHeight > 0 || canvas.clientWidth === 0) return;
      warned = true;
      console.warn("[kinepix] The grid has no height, so nothing shows. Give a height to it or to its container.");
    });
    observer.observe(canvas);
    stops.push(() => observer.disconnect());
  }
  if (typeof IntersectionObserver !== "undefined") {
    const observer = new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1].isIntersecting;
      sync();
    });
    observer.observe(canvas);
    stops.push(() => observer.disconnect());
  }
  stops.push(watchPixelRatio(resize));
  sync();
  apply();
  return grid;
}
