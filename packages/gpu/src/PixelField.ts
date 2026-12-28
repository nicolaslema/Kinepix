import { CAMERA_DISTANCE } from "./camera";
import { acquireContext, releaseContext } from "./gl/context";
import { createProgram, type Program } from "./gl/program";
import { Simulation, STATE_FLOATS } from "./gl/simulation";
import { DRAW_FRAGMENT, DRAW_VERTEX } from "./gl/shaders/draw";
import { SIMULATE_FRAGMENT, SIMULATE_VERTEX } from "./gl/shaders/simulate";
import { resolvePair, resolveProgress } from "./progress";
import { watchPixelRatio } from "./pixel-ratio";
import { QualityController } from "./quality";
import { shapeFromFunction } from "./shapes/fromFunction";
import { drain } from "./shapes/pack";
import type { PixelField, PixelFieldOptions, PixelFieldStats, Shape, ShapePoints, Vec2 } from "./types";

const DEFAULT_COUNT = 80_000;
const MAX_STEP = 0.033; // seconds
const MAX_PULSES = 4;
const PULSE_SECONDS = 1.6;
const STATS_WINDOW_MS = 700;
/** Time per turn to build shapes, so that the page keeps responding. */
const BUILD_BUDGET_MS = 6;
/** Shapes are only built again when the aspect changes more than this. */
const ASPECT_TOLERANCE = 0.01;

/** Not public API. Lets the parity page run the simulation one step at a time. */
export const INTERNALS = Symbol.for("@kinepix/gpu/internals");

/** Stands in for a shape that is still loading when there is no other one to show. */
const SCATTERED = shapeFromFunction((builder) => {
  builder.fillWithStars([[90, 90, 110], [150, 150, 170], [120, 120, 140]]);
});

/**
 * Creates a field of pixels that travel between shapes. It does not start by itself: call
 * `start()`. Throws if WebGL2 is not available, so the caller can choose a fallback.
 */
export function createPixelField(options: PixelFieldOptions): PixelField {
  return new WebGLPixelField(options);
}

/** Shapes that are on the GPU, with the data to upload them again. */
interface View {
  shapes: readonly Shape[];
  points: readonly ShapePoints[];
  motions: readonly Float32Array[];
  count: number;
  aspect: number;
}

interface Gpu {
  simulation: Simulation;
  simulate: Program;
  draw: Program;
}

class WebGLPixelField implements PixelField {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly options: PixelFieldOptions;
  private readonly random: () => number;
  private readonly background: readonly [number, number, number];
  private readonly maxPixelRatio: number;
  /** `null` while the context is lost. */
  private gpu: Gpu | null = null;
  private maxPointSize = Infinity;

  private shapes: readonly Shape[];
  /** What each position showed before, in case its new shape is not available. */
  private previousShapes: readonly Shape[] = [];
  private readonly loads = new WeakMap<Shape, "pending" | "ready" | "failed">();
  private readonly warned = new WeakSet<Shape>();
  private view!: View;
  private count: number;
  private quality: QualityController;
  private buildTimer: ReturnType<typeof setTimeout> | undefined;

  private width = 1;
  private height = 1;
  private aspect = 1;
  private progress = 0;
  private time = 0;

  private started = false;
  private inView = true;
  private destroyed = false;
  private frameId = 0;
  private lastFrame = 0;
  private drawn = false;
  private reducedMotion = false;
  private readonly motionQuery: MediaQueryList | null;
  private readonly viewObserver: IntersectionObserver | null = null;
  private readonly stopWatchingRatio: () => void;

  private readonly pointer = new Float32Array(4); // position and velocity
  private pointerOn = 0;
  private readonly pointerTilt: [number, number] = [0, 0]; // where the tilt is heading
  private readonly tilt: [number, number] = [0, 0];
  private readonly pulses = new Float32Array(MAX_PULSES * 3).fill(-1);
  private nextPulse = 0;

  private windowStart = 0;
  private windowFrames = 0;
  private windowScriptMs = 0;
  private fps = 0;
  private scriptMs = 0;

  constructor(options: PixelFieldOptions) {
    assertShapes(options.shapes);
    this.options = options;
    this.canvas = options.canvas;
    this.shapes = options.shapes;
    this.setProgress(options.progress ?? 0);
    this.count = resolveCount(options.count ?? DEFAULT_COUNT);
    this.quality = new QualityController(this.count, options.adaptive ?? true);
    this.random = options.random ?? Math.random;
    this.background = parseHexColor(options.background ?? "#000000");
    this.maxPixelRatio = options.maxPixelRatio ?? 2;
    const { reducedMotion = "auto" } = options;
    this.motionQuery =
      reducedMotion === "auto" ? (window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null) : null;
    this.reducedMotion = reducedMotion === "always" || (this.motionQuery?.matches ?? false);

    this.gl = acquireContext(this.canvas, this);
    try {
      this.setSize(this.canvas.clientWidth, this.canvas.clientHeight);
      this.requestLoads();
      this.view = drain(this.buildView());
      if (!this.gl.isContextLost()) this.createGpu();
    } catch (error) {
      this.destroyed = true;
      releaseContext(this.canvas, this);
      throw error;
    }

    this.canvas.addEventListener("webglcontextlost", this.handleContextLost);
    this.canvas.addEventListener("webglcontextrestored", this.handleContextRestored);
    document.addEventListener("visibilitychange", this.syncLoop);
    this.motionQuery?.addEventListener?.("change", this.handleMotionChange);
    this.stopWatchingRatio = watchPixelRatio(() => this.resize(this.width, this.height));
    if (typeof IntersectionObserver !== "undefined") {
      this.viewObserver = new IntersectionObserver((entries) => {
        this.inView = entries[entries.length - 1].isIntersecting;
        this.syncLoop();
      });
      this.viewObserver.observe(this.canvas);
    }

    Object.defineProperty(this, INTERNALS, {
      value: { reset: this.reset, step: this.step, draw: this.draw, gl: this.gl }
    });
  }

  setProgress(value: number): void {
    if (!Number.isFinite(value) || value === this.progress) return;
    this.progress = value;
    this.redrawIfStill();
  }

  setPointer(point: Vec2 | null): void {
    if (!point) {
      this.pointerOn = 0;
      return;
    }
    const [x, y] = this.toField(point);
    if (this.pointerOn) {
      this.pointer[2] += (x - this.pointer[0]) * 6;
      this.pointer[3] += (y - this.pointer[1]) * 6;
    }
    this.pointer[0] = x;
    this.pointer[1] = y;
    this.pointerOn = 1;
    this.pointerTilt[0] = point[0] / this.width - 0.5;
    this.pointerTilt[1] = 0.5 - point[1] / this.height;
  }

  pulse(point: Vec2): void {
    if (this.reducedMotion) return;
    const [x, y] = this.toField(point);
    this.pulses.set([x, y, 0], this.nextPulse * 3);
    this.nextPulse = (this.nextPulse + 1) % MAX_PULSES;
  }

  setShapes(shapes: readonly Shape[]): void {
    assertShapes(shapes);
    if (this.destroyed) return;
    this.previousShapes = this.view.shapes;
    this.shapes = shapes;
    for (const shape of shapes) if (this.loads.get(shape) === "failed") this.loads.delete(shape);
    this.requestLoads();
    this.scheduleBuild();
  }

  setCount(count: number): void {
    this.count = resolveCount(count);
    this.quality = new QualityController(this.count, false);
    if (!this.destroyed) this.scheduleBuild();
  }

  resize(width: number, height: number): void {
    if (this.destroyed) return;
    this.setSize(width, height);
    if (Math.abs(this.aspect - this.view.aspect) > ASPECT_TOLERANCE) this.scheduleBuild();
    this.checkPointSizes();
    if (this.drawn) this.draw(); // changing the size of a canvas clears it
    this.redrawIfStill();
  }

  start(): void {
    this.started = true;
    this.syncLoop();
  }

  stop(): void {
    this.started = false;
    this.syncLoop();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stop();
    clearTimeout(this.buildTimer);
    this.viewObserver?.disconnect();
    this.stopWatchingRatio();
    this.motionQuery?.removeEventListener?.("change", this.handleMotionChange);
    document.removeEventListener("visibilitychange", this.syncLoop);
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.handleContextRestored);
    if (this.gpu) {
      this.gpu.simulation.destroy();
      this.gl.deleteProgram(this.gpu.simulate.handle);
      this.gl.deleteProgram(this.gpu.draw.handle);
      this.gpu = null;
    }
    releaseContext(this.canvas, this);
  }

  getStats(): PixelFieldStats {
    return { count: this.view.count, fps: this.fps, scriptMs: this.scriptMs };
  }

  // ---------------------------------------------------------------- size

  private toField(point: Vec2): [number, number] {
    return [((point[0] / this.width) * 2 - 1) * this.drawAspect, 1 - (point[1] / this.height) * 2];
  }

  /** Small differences keep the aspect the shapes were built for, so that they fill the canvas. */
  private get drawAspect(): number {
    return Math.abs(this.aspect - this.view.aspect) > ASPECT_TOLERANCE ? this.aspect : this.view.aspect;
  }

  private setSize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.aspect = this.width / this.height;
    const ratio = Math.min(this.maxPixelRatio, window.devicePixelRatio || 1);
    const pixelWidth = Math.floor(this.width * ratio);
    const pixelHeight = Math.floor(this.height * ratio);
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
  }

  // ---------------------------------------------------------------- shapes

  private requestLoads(): void {
    for (const shape of this.shapes) {
      if (this.loads.has(shape)) continue;
      const loading = shape.load?.();
      this.loads.set(shape, loading ? "pending" : "ready");
      const settle = (state: "ready" | "failed", error?: unknown): void => {
        this.loads.set(shape, state);
        if (this.destroyed || !this.shapes.includes(shape)) return;
        if (state === "ready") this.scheduleBuild();
        else this.options.onError?.(toError(error));
      };
      loading?.then(() => settle("ready"), (error) => settle("failed", error));
    }
  }

  /** The shapes to show now: one that is not available leaves its place to the previous one. */
  private availableShapes(): Shape[] {
    const ready = this.shapes.map((shape, i) => (this.loads.get(shape) === "ready" ? shape : this.previousShapes[i]));
    return ready.map(
      (shape, i) =>
        shape ??
        ready.slice(0, i).reverse().find(Boolean) ??
        ready.slice(i + 1).find(Boolean) ??
        SCATTERED
    );
  }

  /** Builds every shape. The order of the calls to `random` is part of the visual result. */
  private *buildView(): Generator<void, View> {
    const { count, aspect, random } = this;
    const shapes = this.availableShapes();
    const known = this.view as View | undefined;
    const reusable = new Map<Shape, ShapePoints>();
    if (known && known.count === count && Math.abs(known.aspect - aspect) <= ASPECT_TOLERANCE) {
      known.shapes.forEach((shape, i) => reusable.set(shape, known.points[i]));
    }
    const context = { count, aspect, random };
    const points: ShapePoints[] = [];
    for (const [i, shape] of shapes.entries()) {
      let built = reusable.get(shape);
      if (!built) {
        built = shape.buildSteps ? yield* shape.buildSteps(context) : shape.build(context);
        assertPoints(built, count, i);
        reusable.set(shape, built);
        yield;
      }
      points.push(built);
    }
    const motions = shapes.map(({ motion = {} }) =>
      Float32Array.of(motion.tilt?.[0] ?? 0, motion.tilt?.[1] ?? 0, motion.spin ?? 0, motion.pitch ?? 0)
    );
    return { shapes, points, motions, count, aspect };
  }

  /** Builds in short turns while the current shapes stay in motion, then swaps them. */
  private scheduleBuild(): void {
    clearTimeout(this.buildTimer);
    let steps: Generator<void, View> | null = null;
    const work = (): void => {
      try {
        steps ??= this.buildView();
        const deadline = performance.now() + BUILD_BUDGET_MS;
        do {
          const result = steps.next();
          if (result.done) return this.show(result.value);
        } while (performance.now() < deadline);
        this.buildTimer = setTimeout(work);
      } catch (error) {
        this.options.onError?.(toError(error));
      }
    };
    this.buildTimer = setTimeout(work);
  }

  private show(view: View): void {
    const previous = this.view;
    this.view = view;
    if (this.gpu) {
      const { simulation } = this.gpu;
      const resized = view.count !== previous.count;
      simulation.upload(
        view.points,
        resized ? resamplePixels(simulation.readState(), previous.count, this.createPixels(view)) : undefined
      );
      this.checkPointSizes();
    }
    this.quality.settle();
    this.resetClock();
    this.redrawIfStill();
  }

  /** Pixels start close to the shape in view, so the first frames show them settling. */
  private createPixels(view: View): Pixels {
    const { random } = this;
    const { count, points } = view;
    const last = points.length - 1;
    const { positions } = points[Math.round(Math.max(0, Math.min(last, this.progress)))];
    const state = new Float32Array(count * STATE_FLOATS);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      state[i * 6] = positions[i * 4] * 0.9;
      state[i * 6 + 1] = positions[i * 4 + 1] * 0.7 - 0.1;
      state[i * 6 + 2] = positions[i * 4 + 2] + (this.reducedMotion ? 0 : (random() - 0.5) * 0.8);
      // Position plus chance: neighbors leave together, but not all at once
      seeds[i] = (0.55 * i) / count + 0.45 * random();
    }
    return { state, seeds };
  }

  private checkPointSizes(): void {
    this.view.shapes.forEach((shape, i) => {
      if (this.warned.has(shape)) return;
      const size = largestPoint(this.view.points[i]) * this.canvas.height * 0.5;
      if (size <= this.maxPointSize) return;
      this.warned.add(shape);
      console.warn(
        `[@kinepix/gpu] Shape ${i} has pixels of up to ${Math.round(size)} px, but this device draws ` +
          `${this.maxPointSize} px at most: gaps may appear. Use more pixels or smaller ones.`
      );
    });
  }

  // ---------------------------------------------------------------- graphics context

  private createGpu(): void {
    const { gl } = this;
    const simulate = createProgram(gl, SIMULATE_VERTEX, SIMULATE_FRAGMENT, ["nextPosition", "nextVelocity"]);
    const draw = createProgram(gl, DRAW_VERTEX, DRAW_FRAGMENT);
    const simulation = new Simulation(gl);
    simulation.upload(this.view.points, this.createPixels(this.view));
    this.maxPointSize = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null)?.[1] ?? Infinity;
    this.gpu = { simulation, simulate, draw };
    this.checkPointSizes();
  }

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault(); // asks the browser to restore it
    this.gpu = null; // everything on the GPU is already gone
    this.syncLoop();
  };

  private readonly handleContextRestored = (): void => {
    try {
      this.createGpu();
      this.syncLoop();
    } catch (error) {
      this.options.onError?.(toError(error));
    }
  };

  // ---------------------------------------------------------------- loop

  private readonly syncLoop = (): void => {
    const active = this.started && this.inView && !document.hidden && !this.destroyed && this.gpu !== null;
    if (active && !this.frameId) {
      this.resetClock();
      this.frameId = requestAnimationFrame(this.frame);
    } else if (!active && this.frameId) {
      cancelAnimationFrame(this.frameId);
      this.frameId = 0;
    }
  };

  /** With reduced motion there is no loop: each change draws a single frame. */
  private redrawIfStill(): void {
    if (this.reducedMotion) this.syncLoop();
  }

  private readonly handleMotionChange = (event: MediaQueryListEvent): void => {
    this.reducedMotion = event.matches;
    this.pulses.fill(-1);
    this.syncLoop();
  };

  private readonly frame = (now: number): void => {
    this.frameId = 0;
    if (!this.reducedMotion) this.frameId = requestAnimationFrame(this.frame);
    const dt = Math.max(0, Math.min(MAX_STEP, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    const start = performance.now();
    this.step(dt);
    this.draw();
    this.windowScriptMs += performance.now() - start;
    if (!this.reducedMotion) this.measure(now);
  };

  private readonly step = (dt: number): void => {
    if (!this.gpu) return;
    const { gl, pointer, pulses, reducedMotion, tilt } = this;
    const { simulate, simulation } = this.gpu;
    if (!reducedMotion) {
      this.time += dt;
      const follow = Math.min(1, dt * 4);
      tilt[0] += (this.pointerTilt[0] - tilt[0]) * follow;
      tilt[1] += (this.pointerTilt[1] - tilt[1]) * follow;
    }

    const pair = this.useProgram(simulate);
    const { uniforms } = simulate;
    const { shapes, motions } = this.view;
    const next = Math.min(pair + 1, shapes.length - 1);
    gl.uniform1f(uniforms.instant, reducedMotion ? 1 : 0);
    gl.uniform1f(uniforms.dt, dt);
    gl.uniform2f(uniforms.tilt, reducedMotion ? 0 : tilt[0], reducedMotion ? 0 : tilt[1]);
    gl.uniform4fv(uniforms.pointer, pointer);
    gl.uniform1f(uniforms.pointerOn, this.pointerOn);
    gl.uniform3fv(uniforms.pulses, pulses);
    gl.uniform4fv(uniforms.motionA, motions[pair]);
    gl.uniform4fv(uniforms.motionB, motions[next]);
    gl.uniform2f(uniforms.wavesOn, shapes[pair].motion?.waves ? 1 : 0, shapes[next].motion?.waves ? 1 : 0);

    for (let i = 2; i < pulses.length; i += 3) {
      if (pulses[i] < 0) continue;
      pulses[i] += dt;
      if (pulses[i] > PULSE_SECONDS) pulses[i] = -1;
    }
    const slowdown = Math.exp(-dt * 10);
    pointer[2] *= slowdown;
    pointer[3] *= slowdown;

    simulation.advance(pair);
  };

  private readonly draw = (): void => {
    if (!this.gpu) return;
    const { gl, background } = this;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(background[0], background[1], background[2], 1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const pair = this.useProgram(this.gpu.draw);
    const { uniforms } = this.gpu.draw;
    const { shapes } = this.view;
    const next = Math.min(pair + 1, shapes.length - 1);
    gl.uniform1f(uniforms.canvasHeight, this.canvas.height);
    gl.uniform1f(uniforms.aspect, this.drawAspect);
    gl.uniform3f(uniforms.background, background[0], background[1], background[2]);
    gl.uniform2f(uniforms.breatheOn, shapes[pair].motion?.breathe ? 1 : 0, shapes[next].motion?.breathe ? 1 : 0);
    this.gpu.simulation.draw(pair);
    this.drawn = true;
  };

  /** Activates a program, sets the uniforms both share and returns the pair of shapes in view. */
  private useProgram({ handle, uniforms }: Program): number {
    const { gl } = this;
    const last = this.view.shapes.length - 1;
    const progress = this.reducedMotion ? Math.round(this.progress) : this.progress;
    const pair = resolvePair(progress, last);
    gl.useProgram(handle);
    gl.uniform1f(uniforms.progress, resolveProgress(progress, last));
    gl.uniform1f(uniforms.cameraDistance, CAMERA_DISTANCE);
    gl.uniform1f(uniforms.time, this.time);
    return pair;
  }

  private measure(now: number): void {
    this.windowFrames++;
    const elapsed = now - this.windowStart;
    if (elapsed < STATS_WINDOW_MS) return;
    this.fps = (this.windowFrames * 1000) / elapsed;
    this.scriptMs = this.windowScriptMs / this.windowFrames;
    this.windowStart = now;
    this.windowFrames = 0;
    this.windowScriptMs = 0;

    const count = this.quality.update(this.fps);
    if (count === null) return;
    this.count = count;
    this.scheduleBuild();
    this.options.onQualityChange?.(count);
  }

  private resetClock(): void {
    this.lastFrame = this.windowStart = performance.now();
    this.windowFrames = 0;
    this.windowScriptMs = 0;
  }

  private readonly reset = (count: number): void => {
    this.stop();
    clearTimeout(this.buildTimer);
    this.time = 0;
    this.tilt.fill(0);
    this.pointerTilt.fill(0);
    this.pointer.fill(0);
    this.pointerOn = 0;
    this.pulses.fill(-1);
    this.count = count;
    this.view = { ...this.view, count: 0 }; // builds everything again
    this.view = drain(this.buildView());
    this.gpu?.simulation.upload(this.view.points, this.createPixels(this.view));
  };
}

interface Pixels {
  state: Float32Array;
  seeds: Float32Array;
}

/**
 * Carries position and velocity over to a different number of pixels. Indices follow the x
 * order of the shapes, so each new pixel takes the state of one with a similar place.
 */
function resamplePixels(state: Float32Array, previousCount: number, next: Pixels): Pixels {
  const count = next.seeds.length;
  for (let i = 0; i < count; i++) {
    const from = Math.floor((i * previousCount) / count) * STATE_FLOATS;
    next.state.set(state.subarray(from, from + STATE_FLOATS), i * STATE_FLOATS);
  }
  return next;
}

/** Size of the biggest pixel on screen, as a share of half the canvas height. */
function largestPoint({ positions }: ShapePoints): number {
  let largest = 0;
  for (let i = 0; i < positions.length; i += 4) {
    const size = (positions[i + 3] * CAMERA_DISTANCE) / Math.max(0.25, CAMERA_DISTANCE - positions[i + 2]);
    if (size > largest) largest = size;
  }
  return largest;
}

function assertShapes(shapes: readonly Shape[]): void {
  if (shapes.length === 0) throw new Error("PixelField needs at least one shape.");
}

function assertPoints(points: ShapePoints, count: number, index: number): void {
  if (points.positions.length !== count * 4 || points.colors.length !== count * 4) {
    throw new Error(`Shape ${index} must return ${count} points, with 4 values per point.`);
  }
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

function resolveCount(count: number): number {
  if (!Number.isFinite(count) || count < 1) throw new Error("PixelField count must be 1 or more.");
  return Math.floor(count);
}

function parseHexColor(color: string): readonly [number, number, number] {
  const short = /^#([\da-f])([\da-f])([\da-f])$/i.exec(color);
  const full = short ? `#${short.slice(1).map((c) => c + c).join("")}` : color;
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(full);
  if (!match) throw new Error(`PixelField background must be a hexadecimal color, got "${color}".`);
  return [parseInt(match[1], 16) / 255, parseInt(match[2], 16) / 255, parseInt(match[3], 16) / 255];
}
