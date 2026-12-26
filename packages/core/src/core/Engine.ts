import { GameLoop } from "./GameLoop";
import { DrawnFrame } from "./DrawnFrame";
import { EngineLoopOptions, EngineOptions, QualityLevel } from "./types";
import { Renderer } from "../renderers/Renderer";
import { Scene, type RemoveEntityOptions } from "../scene/Scene";
import { Entity } from "../scene/Entity";
import { InputSystem } from "../input/InputSystem";
import { Time } from "./Time";
import { Scheduler } from "./Scheduler";
import { Camera2D } from "../renderers/Camera2D";
import { IRenderer } from "../renderers/IRenderer";

export class Engine {
  private readonly canvas: HTMLCanvasElement;
  private renderer: IRenderer;
  private loop: GameLoop;
  private scene: Scene;
  private input: InputSystem;
  private time: Time;
  private scheduler: Scheduler;
  private camera: Camera2D;
  private clearColor: string | null;
  private readonly quality: QualityLevel;
  private readonly loopTuning: Required<EngineLoopOptions>;
  private dpr: number;
  private width: number;
  private height: number;
  /** True when the context may have lost its scale, or kept transforms from a drawing error. */
  private contextIsDirty = false;
  private readonly drawnFrame = new DrawnFrame();

  // ==============================
  // Mouse State (expuesto para influences)
  // ==============================

  public mouse = {
    x: 0,
    y: 0,
    inside: false,
    down: false
  };

  constructor(options: EngineOptions) {
    const { canvas, width, height, rendererFactory, loop } = options;

    if (typeof canvas?.getContext !== "function") {
      throw new Error("Engine needs a canvas element. In React, create it inside an effect, once the canvas is mounted.");
    }
    checkSize(width, height);

    this.width = width;
    this.height = height;
    this.clearColor = options.clearColor === undefined ? "black" : options.clearColor;
    this.quality = options.quality ?? "medium";
    this.loopTuning = resolveLoopTuning(this.quality, loop);
    this.dpr = Math.max(1, resolvePositiveNumber(options.devicePixelRatio, window.devicePixelRatio || 1));

    this.renderer = rendererFactory
      ? rendererFactory(canvas)
      : new Renderer(canvas);
    this.scene = new Scene();
    this.input = new InputSystem(canvas);
    this.time = new Time();
    this.scheduler = new Scheduler();
    this.camera = new Camera2D();
    this.renderer.resize(width, height, this.dpr);
    this.canvas = canvas;
    canvas.addEventListener?.("contextrestored", this.handleContextRestored);

    this.loop = new GameLoop((deltaTime: number) => {
      this.update(deltaTime);
    }, {
      fixedTimeStep: this.loopTuning.fixedTimeStep,
      maxDelta: this.loopTuning.maxDelta,
      maxUpdatesPerFrame: this.loopTuning.maxUpdatesPerFrame,
      onRender: (alpha: number, renderDelta: number) => {
        if (this.needsDrawing()) this.render(alpha, renderDelta);
      },
      getTimeScale: () => this.time.timeScale
    });
  }

  // ==============================
  // Internal lifecycle
  // ==============================

  private update(simulationDelta: number): void {
    const fixedSimulationDelta = this.time.updateSimulation(simulationDelta);
    const mouse = this.input.getMouse();

    this.mouse.x = mouse.x;
    this.mouse.y = mouse.y;
    this.mouse.inside = mouse.inside;
    this.mouse.down = mouse.isDown;

    this.scheduler.runPhase("preUpdate", fixedSimulationDelta, 1);
    this.scheduler.runPhase("update", fixedSimulationDelta, 1);
    this.scene.update(fixedSimulationDelta);
    this.scheduler.runPhase("postUpdate", fixedSimulationDelta, 1);
  }

  /** False when the canvas already shows what would be drawn. */
  private needsDrawing(): boolean {
    const { scheduler, camera } = this;
    const changed = this.drawnFrame.update(this.scene.getEntities(), [camera.x, camera.y, camera.zoom, this.clearColor]);
    return changed || this.contextIsDirty ||
      scheduler.hasTasks("preRender") || scheduler.hasTasks("render") || scheduler.hasTasks("postRender");
  }

  /** The browser took the canvas back, for example to free graphics memory, and returned it empty. */
  private readonly handleContextRestored = (): void => {
    this.contextIsDirty = true;
  };

  private render(alpha = 1, renderDelta = 0): void {
    if (this.contextIsDirty) {
      this.renderer.resize(this.width, this.height, this.dpr); // gives the context back as new
      this.contextIsDirty = false;
    }
    try {
      this.draw(alpha, renderDelta);
    } catch (error) {
      this.contextIsDirty = true;
      throw error;
    }
  }

  private draw(alpha: number, renderDelta: number): void {
    this.time.updateRender(renderDelta);
    const ctx = this.renderer.getContext();

    ctx.save();

    this.renderer.clear(this.clearColor);
    this.scheduler.runPhase("preRender", this.time.renderDelta, alpha);

    this.camera.apply(ctx);

    this.scheduler.runPhase("render", this.time.renderDelta, alpha);
    this.scene.render(this.renderer, alpha);
    this.scheduler.runPhase("postRender", this.time.renderDelta, alpha);

    ctx.restore();
  }

  // ==============================
  // Public API
  // ==============================

  /** Also starts again after an error in a frame, which stops the engine. */
  start(): void {
    this.loop.start();
  }

  stop(): void {
    this.loop.stop();
  }

  destroy(): void {
    this.stop();
    this.canvas.removeEventListener?.("contextrestored", this.handleContextRestored);
    try {
      this.scene.destroy();
    } finally {
      this.input.destroy();
      this.renderer.destroy?.();
    }
  }

  // ==============================
  // Scene Management
  // ==============================

  addEntity(entity: Entity): void {
    this.scene.add(entity);
  }

  /** Also destroys the entity. With `keep`, it can be added again, and destroying it is up to you. */
  removeEntity(entity: Entity, options?: RemoveEntityOptions): void {
    this.scene.remove(entity, options);
  }

  getScene(): Scene {
    return this.scene;
  }

  // ==============================
  // Systems Access
  // ==============================

  getRenderer(): IRenderer {
    return this.renderer;
  }

  getInput(): InputSystem {
    return this.input;
  }

  getCamera(): Camera2D {
    return this.camera;
  }

  getTime(): Time {
    return this.time;
  }

  getScheduler(): Scheduler {
    return this.scheduler;
  }

  getFPS(): number {
    return this.loop.getFPS();
  }

  isRunning(): boolean {
    return this.loop.isRunning();
  }

  /** `devicePixelRatio` keeps its value when omitted. Resizing clears the canvas: see `redraw`. */
  resize(width: number, height: number, devicePixelRatio?: number): void {
    checkSize(width, height);
    this.dpr = Math.max(1, resolvePositiveNumber(devicePixelRatio, this.dpr));
    this.width = width;
    this.height = height;
    this.renderer.resize(width, height, this.dpr);
    this.drawnFrame.forget();
  }

  /**
   * Draws the current state right away, for example after `resize`, to avoid a blank frame.
   * Also needed if you draw on the canvas yourself: at rest, the engine does not draw.
   */
  redraw(): void {
    this.render(1, 0);
  }

  getSize(): { width: number; height: number } {
    return {
      width: this.width,
      height: this.height
    };
  }

  setClearColor(color: string | null): void {
    this.clearColor = color;
  }

  getClearColor(): string | null {
    return this.clearColor;
  }

  getQuality(): QualityLevel {
    return this.quality;
  }

  getLoopTuning(): Readonly<Required<EngineLoopOptions>> {
    return this.loopTuning;
  }
}

function checkSize(width: number, height: number): void {
  for (const [name, value] of Object.entries({ width, height })) {
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`Engine ${name} must be a number of pixels, 0 or more, got ${value}.`);
    }
  }
}

function resolveLoopTuning(
  quality: QualityLevel,
  loop?: EngineLoopOptions
): Required<EngineLoopOptions> {
  const defaults = getQualityLoopDefaults(quality);
  return {
    fixedTimeStep: resolvePositiveNumber(loop?.fixedTimeStep, defaults.fixedTimeStep),
    maxDelta: resolvePositiveNumber(loop?.maxDelta, defaults.maxDelta),
    maxUpdatesPerFrame: resolvePositiveInteger(
      loop?.maxUpdatesPerFrame,
      defaults.maxUpdatesPerFrame
    )
  };
}

function getQualityLoopDefaults(quality: QualityLevel): Required<EngineLoopOptions> {
  if (quality === "low") {
    return {
      fixedTimeStep: 1000 / 45,
      maxDelta: 200,
      maxUpdatesPerFrame: 3
    };
  }
  if (quality === "high") {
    return {
      fixedTimeStep: 1000 / 75,
      maxDelta: 250,
      maxUpdatesPerFrame: 3
    };
  }
  return {
    fixedTimeStep: 1000 / 60,
    maxDelta: 250,
    maxUpdatesPerFrame: 3
  };
}

function resolvePositiveNumber(value: number | undefined, fallback: number): number {
  if (typeof value !== "number") return fallback;
  if (!Number.isFinite(value)) return fallback;
  if (value <= 0) return fallback;
  return value;
}

function resolvePositiveInteger(value: number | undefined, fallback: number): number {
  if (typeof value !== "number") return fallback;
  if (!Number.isFinite(value)) return fallback;
  const rounded = Math.floor(value);
  if (rounded <= 0) return fallback;
  return rounded;
}
