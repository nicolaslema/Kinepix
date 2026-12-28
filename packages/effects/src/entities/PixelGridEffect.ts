import { Entity, IRenderer, type EnginePointerSource } from "@kinepix/core";
import {
  PixelGridConfig,
  PixelGridEffectErrorEvent,
  PixelGridInfluenceOptions,
  PixelGridMaskErrorEvent,
  ResolvedPixelGridConfig
} from "./pixel-grid/types";
import { resolvePixelGridConfig } from "./pixel-grid/normalizeConfig";
import {
  createPixelGridRuntimeController,
  PixelGridRuntimeController
} from "./pixel-grid/internal/runtime-controller";
import { PixelGridDrawer } from "./pixel-grid/drawer";
import { prefersReducedMotion } from "../utils/reduced-motion";

export interface PixelGridDebugSnapshot {
  totalCells: number;
  activeCells: number;
  activeRipples: number;
  timeline: { playing: boolean; stepIndex: number };
}

export interface PixelGridEffectEvents {
  onMaskError?: (event: PixelGridMaskErrorEvent) => void;
  /** The sequence arrived at another step. */
  onMaskStep?: (stepIndex: number) => void;
  /** One of `customEffects` failed. Without it, the error goes to the console. */
  onEffectError?: (event: PixelGridEffectErrorEvent) => void;
}

function toPixels(value: number, name: string): number {
  if (!Number.isFinite(value)) {
    throw new Error(`PixelGridEffect ${name} must be a number of pixels, got ${value}.`);
  }
  return Math.max(1, Math.round(value));
}

export class PixelGridEffect extends Entity {
  private runtime: PixelGridRuntimeController;
  private influenceOptions: PixelGridInfluenceOptions;
  private reducedMotionActive = false;
  private readonly events: PixelGridEffectEvents;
  private shownWarnings = new Set<string>();
  private canvasBackground: string | null | undefined;
  private width: number;
  private height: number;

  constructor(
    private engine: EnginePointerSource,
    width: number,
    height: number,
    config: PixelGridConfig,
    influenceOptions: PixelGridInfluenceOptions = {
      ripple: true,
      hover: true,
      organic: false
    },
    events: PixelGridEffectEvents = {}
  ) {
    super();
    if (!engine?.mouse) {
      throw new Error("PixelGridEffect needs an engine: an Engine, or an object with a mouse.");
    }
    if (typeof config !== "object" || config === null) {
      throw new Error("PixelGridEffect needs a config object with colors, gap, expandEase and breathSpeed.");
    }
    this.events = events;

    this.influenceOptions = { ...influenceOptions };
    const resolvedConfig = this.resolveConfig(config);
    this.width = toPixels(width, "width");
    this.height = toPixels(height, "height");
    this.runtime = createPixelGridRuntimeController({
      engine: this.engine,
      width: this.width,
      height: this.height,
      influenceOptions: this.influenceOptions,
      resolvedConfig,
      onMaskError: this.events.onMaskError,
      onMaskStep: this.events.onMaskStep,
      onEffectError: (name, reason) => {
        const error = reason instanceof Error ? reason : new Error(String(reason));
        if (this.events.onEffectError) this.events.onEffectError({ name, error });
        else console.error(`[PixelGridEffect] The effect "${name}" failed and is off.`, error);
      }
    });
    this.emitConfigWarnings(this.runtime.getWarnings());
  }

  /** Validates the options and applies the ones that do not belong to the grid itself. */
  private resolveConfig(config: PixelGridConfig): ResolvedPixelGridConfig {
    const resolved = resolvePixelGridConfig(config);
    this.emitConfigWarnings(resolved.warnings);
    this.reducedMotionActive = resolved.respectReducedMotion && prefersReducedMotion();
    if (this.reducedMotionActive) {
      resolved.breathing.enabled = false;
      resolved.hoverEffects.magnetic.enabled = false;
      resolved.hoverEffects.jitter = 0;
      resolved.depth.tilt = resolved.depth.sway = 0; // the relief stays, because it does not move
      for (const { transition } of resolved.maskTimeline.steps) {
        if (transition.mode === "travel") transition.mode = "fade";
      }
    }
    if (config.canvasBackground !== undefined && config.canvasBackground !== this.canvasBackground) {
      this.engine.setClearColor?.(config.canvasBackground);
    }
    this.canvasBackground = config.canvasBackground;
    return resolved;
  }

  private emitConfigWarnings(warnings: string[]): void {
    if (warnings.length === 0) return;
    if (typeof console === "undefined" || typeof console.warn !== "function") return;

    for (const warning of warnings) {
      if (this.shownWarnings.has(warning)) continue;
      this.shownWarnings.add(warning);
      console.warn(`[PixelGridEffect] ${warning}`);
    }
  }

  /**
   * Changes the options without restarting. `config` replaces the previous one completely, as
   * if it had been passed to the constructor; cells, ripples, noise and the mask sequence
   * carry on where they were. Images load again only if their `src` changes.
   */
  setOptions(
    config: PixelGridConfig,
    influenceOptions: PixelGridInfluenceOptions = this.influenceOptions
  ): void {
    this.influenceOptions = { ...influenceOptions };
    const resolvedConfig = this.resolveConfig(config);
    this.runtime.setOptions(resolvedConfig, this.influenceOptions);
    const gridWarnings = this.runtime.getWarnings();
    this.emitConfigWarnings(gridWarnings);
    // Forgets warnings that no longer apply, so they show again if the problem comes back.
    this.shownWarnings = new Set([...resolvedConfig.warnings, ...gridWarnings]);
  }

  override update(delta: number): void {
    this.runtime.update(delta);
  }

  override render(renderer: IRenderer, alpha = 1): void {
    this.runtime.render(renderer, alpha);
  }

  override getRenderVersion(): number | null {
    return this.runtime.getRenderVersion();
  }

  /**
   * Draws the cells with another backend, such as `createGridDrawer()` of `@kinepix/gpu`. Null
   * goes back to Canvas 2D. The effect disposes the drawer when it is replaced or destroyed.
   */
  setDrawer(drawer: PixelGridDrawer | null): void {
    this.runtime.setDrawer(drawer);
  }

  triggerRipple(x: number, y: number): void {
    if (this.reducedMotionActive) return;
    this.runtime.triggerRipple(x, y);
  }

  isReducedMotionActive(): boolean {
    return this.reducedMotionActive;
  }

  /**
   * Resizes the grid in place. Cells present in both grids keep their size, color and
   * breathing phase; masks, ripples and the mask timeline carry on where they were.
   */
  resize(width: number, height: number): void {
    const nextWidth = toPixels(width, "width");
    const nextHeight = toPixels(height, "height");
    if (nextWidth === this.width && nextHeight === this.height) return;

    this.width = nextWidth;
    this.height = nextHeight;
    this.runtime.resize(this.width, this.height);
    this.emitConfigWarnings(this.runtime.getWarnings());
  }

  override onDestroy(): void {
    this.runtime.destroy();
  }

  setCanvasBackground(background: string | null): void {
    this.engine.setClearColor?.(background);
  }

  playMaskTimeline(): void {
    this.runtime.playMaskTimeline();
  }

  pauseMaskTimeline(): void {
    this.runtime.pauseMaskTimeline();
  }

  /**
   * Goes to a step of the sequence with the transition of the current step, or at once with
   * `animate: false`. A sequence that was playing goes on from there, and one that was not stays.
   */
  goToMaskStep(stepIndex: number, { animate = true }: { animate?: boolean } = {}): void {
    this.runtime.goToMaskStep(stepIndex, animate);
  }

  /**
   * Stops the sequence at a position, in any direction: `0` is the first step, `1` the second
   * one, and `0.5` is halfway through the transition between them. For example, with the scroll.
   */
  seekMaskTimeline(position: number): void {
    this.runtime.seekMaskTimeline(position);
  }

  resetMaskTimeline(): void {
    this.runtime.resetMaskTimeline();
  }

  getMaskTimelineState(): { playing: boolean; stepIndex: number } {
    return this.runtime.getMaskTimelineState();
  }

  getDebugSnapshot(): PixelGridDebugSnapshot {
    return this.runtime.getDebugSnapshot();
  }
}
