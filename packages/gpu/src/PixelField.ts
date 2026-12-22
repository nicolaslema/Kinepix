import { CAMERA_DISTANCE } from "./camera";
import { createProgram, type Program } from "./gl/program";
import { Simulation } from "./gl/simulation";
import { DRAW_FRAGMENT, DRAW_VERTEX } from "./gl/shaders/draw";
import { SIMULATE_FRAGMENT, SIMULATE_VERTEX } from "./gl/shaders/simulate";
import { resolvePair, resolveProgress } from "./progress";
import type { PixelField, PixelFieldOptions, PixelFieldStats, Shape, ShapePoints, Vec2 } from "./types";

const DEFAULT_COUNT = 80_000;
const MAX_STEP = 0.033; // seconds
const MAX_PULSES = 4;
const PULSE_SECONDS = 1.6;
const STATS_WINDOW_MS = 700;
const REDUCED_COUNT = 30_000;
const MIN_FPS = 35;

/** Not public API. Lets the parity page run the simulation one step at a time. */
export const INTERNALS = Symbol.for("@kinepix/gpu/internals");

/**
 * Creates a field of pixels that travel between shapes. It does not start by itself: call
 * `start()`. Throws if WebGL2 is not available, so the caller can choose a fallback.
 */
export function createPixelField(options: PixelFieldOptions): PixelField {
  return new WebGLPixelField(options);
}

class WebGLPixelField implements PixelField {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly simulateProgram: Program;
  private readonly drawProgram: Program;
  private readonly simulation: Simulation;
  private readonly random: () => number;
  private readonly background: readonly [number, number, number];
  private readonly maxPixelRatio: number;
  private readonly reducedMotion: boolean;
  private readonly options: PixelFieldOptions;

  private shapes: readonly Shape[];
  private motions: Float32Array[] = [];
  private count: number;
  private width = 1;
  private height = 1;
  private aspect = 1;
  private progress = 0;
  private time = 0;
  private frameId = 0;
  private running = false;
  private destroyed = false;
  private lastFrame = 0;

  private readonly pointer = new Float32Array(4); // position and velocity
  private pointerOn = 0;
  private readonly pointerTilt: [number, number] = [0, 0]; // where the tilt is heading
  private readonly tilt: [number, number] = [0, 0];
  private readonly pulses = new Float32Array(MAX_PULSES * 3).fill(-1);
  private nextPulse = 0;

  private adaptive: boolean;
  private slowWindows = 0;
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
    this.count = resolveCount(options.count ?? DEFAULT_COUNT);
    this.random = options.random ?? Math.random;
    this.background = parseHexColor(options.background ?? "#000000");
    this.maxPixelRatio = options.maxPixelRatio ?? 2;
    this.adaptive = options.adaptive ?? true;
    this.reducedMotion =
      options.reducedMotion === "always" ||
      (options.reducedMotion !== "never" && prefersReducedMotion());

    const gl = this.canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      powerPreference: "high-performance"
    });
    if (!gl) throw new Error("PixelField needs WebGL2, which is not available in this browser.");
    this.gl = gl;
    this.simulateProgram = createProgram(gl, SIMULATE_VERTEX, SIMULATE_FRAGMENT, ["nextPosition", "nextVelocity"]);
    this.drawProgram = createProgram(gl, DRAW_VERTEX, DRAW_FRAGMENT);
    this.simulation = new Simulation(gl);

    this.setSize(this.canvas.clientWidth, this.canvas.clientHeight);
    this.build(true);
    this.canvas.addEventListener("webglcontextlost", this.handleContextLost);
    document.addEventListener("visibilitychange", this.resetClock);

    Object.defineProperty(this, INTERNALS, {
      value: { reset: this.reset, step: this.step, draw: this.draw, gl }
    });
  }

  setProgress(value: number): void {
    if (Number.isFinite(value)) this.progress = value;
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
    this.shapes = shapes;
    this.build(false);
  }

  setCount(count: number): void {
    const next = resolveCount(count);
    this.adaptive = false;
    if (this.destroyed || next === this.count) return;
    this.count = next;
    this.resetClock();
    this.build(true);
  }

  resize(width: number, height: number): void {
    if (this.destroyed) return;
    const previousAspect = this.aspect;
    this.setSize(width, height);
    if (Math.abs(this.aspect - previousAspect) > 0.01) this.build(false);
    else this.aspect = previousAspect; // keep matching the shapes already built
  }

  start(): void {
    if (this.running || this.destroyed) return;
    this.running = true;
    this.resetClock();
    this.frameId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.frameId);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.stop();
    this.destroyed = true;
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    document.removeEventListener("visibilitychange", this.resetClock);
    this.simulation.destroy();
    this.gl.deleteProgram(this.simulateProgram.handle);
    this.gl.deleteProgram(this.drawProgram.handle);
  }

  getStats(): PixelFieldStats {
    return { count: this.count, fps: this.fps, scriptMs: this.scriptMs };
  }

  private toField(point: Vec2): [number, number] {
    return [((point[0] / this.width) * 2 - 1) * this.aspect, 1 - (point[1] / this.height) * 2];
  }

  private setSize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.aspect = this.width / this.height;
    const ratio = Math.min(this.maxPixelRatio, window.devicePixelRatio || 1);
    this.canvas.width = this.width * ratio;
    this.canvas.height = this.height * ratio;
  }

  /** Builds every shape. The order of the calls to `random` is part of the visual result. */
  private build(restart: boolean): void {
    const { count, random } = this;
    const context = { count, aspect: this.aspect, random };
    const built = this.shapes.map((shape, i) => assertPoints(shape.build(context), count, i));
    this.motions = this.shapes.map(({ motion = {} }) =>
      Float32Array.of(motion.tilt?.[0] ?? 0, motion.tilt?.[1] ?? 0, motion.spin ?? 0, motion.pitch ?? 0)
    );
    this.simulation.upload(built, restart ? this.createPixels(built) : undefined);
  }

  /** Pixels start close to the shape in view, so the first frames show them settling. */
  private createPixels(built: readonly ShapePoints[]): { state: Float32Array; seeds: Float32Array } {
    const { count, random } = this;
    const last = built.length - 1;
    const { positions } = built[Math.round(Math.max(0, Math.min(last, this.progress)))];
    const state = new Float32Array(count * 6);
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

  private readonly frame = (now: number): void => {
    this.frameId = requestAnimationFrame(this.frame);
    const dt = Math.min(MAX_STEP, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const start = performance.now();
    this.step(dt);
    this.draw();
    this.windowScriptMs += performance.now() - start;
    this.measure(now);
  };

  private readonly step = (dt: number): void => {
    const { gl, pointer, pulses, tilt } = this;
    if (!this.reducedMotion) this.time += dt;
    const follow = Math.min(1, dt * 4);
    tilt[0] += (this.pointerTilt[0] - tilt[0]) * follow;
    tilt[1] += (this.pointerTilt[1] - tilt[1]) * follow;

    const pair = this.useProgram(this.simulateProgram);
    const { uniforms } = this.simulateProgram;
    const next = Math.min(pair + 1, this.shapes.length - 1);
    gl.uniform1f(uniforms.dt, dt);
    gl.uniform2f(uniforms.tilt, tilt[0], tilt[1]);
    gl.uniform4fv(uniforms.pointer, pointer);
    gl.uniform1f(uniforms.pointerOn, this.reducedMotion ? 0 : this.pointerOn);
    gl.uniform3fv(uniforms.pulses, pulses);
    gl.uniform4fv(uniforms.motionA, this.motions[pair]);
    gl.uniform4fv(uniforms.motionB, this.motions[next]);
    gl.uniform2f(uniforms.wavesOn, this.shapes[pair].motion?.waves ? 1 : 0, this.shapes[next].motion?.waves ? 1 : 0);

    for (let i = 2; i < pulses.length; i += 3) {
      if (pulses[i] < 0) continue;
      pulses[i] += dt;
      if (pulses[i] > PULSE_SECONDS) pulses[i] = -1;
    }
    const slowdown = Math.exp(-dt * 10);
    pointer[2] *= slowdown;
    pointer[3] *= slowdown;

    this.simulation.advance(pair);
  };

  private readonly draw = (): void => {
    const { gl, background } = this;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(background[0], background[1], background[2], 1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const pair = this.useProgram(this.drawProgram);
    const { uniforms } = this.drawProgram;
    const next = Math.min(pair + 1, this.shapes.length - 1);
    gl.uniform1f(uniforms.canvasHeight, this.canvas.height);
    gl.uniform1f(uniforms.aspect, this.aspect);
    gl.uniform3f(uniforms.background, background[0], background[1], background[2]);
    gl.uniform2f(uniforms.breatheOn, this.shapes[pair].motion?.breathe ? 1 : 0, this.shapes[next].motion?.breathe ? 1 : 0);
    this.simulation.draw(pair);
  };

  /** Activates a program, sets the uniforms both share and returns the pair of shapes in view. */
  private useProgram({ handle, uniforms }: Program): number {
    const { gl } = this;
    const last = this.shapes.length - 1;
    const pair = resolvePair(this.progress, last);
    gl.useProgram(handle);
    gl.uniform1f(uniforms.progress, resolveProgress(this.progress, last));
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

    if (!this.adaptive || this.count <= REDUCED_COUNT || this.fps >= MIN_FPS) return;
    if (++this.slowWindows <= 2) return;
    this.slowWindows = 0;
    this.count = REDUCED_COUNT;
    this.build(true);
    this.options.onQualityChange?.(this.count);
  }

  private readonly resetClock = (): void => {
    this.lastFrame = this.windowStart = performance.now();
    this.windowFrames = 0;
    this.windowScriptMs = 0;
  };

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.stop();
    this.options.onError?.(new Error("The WebGL context was lost."));
  };

  private readonly reset = (count: number): void => {
    this.stop();
    this.time = 0;
    this.tilt.fill(0);
    this.pointerTilt.fill(0);
    this.pointer.fill(0);
    this.pointerOn = 0;
    this.pulses.fill(-1);
    this.count = count;
    this.build(true);
  };
}

function assertShapes(shapes: readonly Shape[]): void {
  if (shapes.length === 0) throw new Error("PixelField needs at least one shape.");
}

function assertPoints(points: ShapePoints, count: number, index: number): ShapePoints {
  if (points.positions.length !== count * 4 || points.colors.length !== count * 4) {
    throw new Error(`Shape ${index} must return ${count} points, with 4 values per point.`);
  }
  return points;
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

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}
