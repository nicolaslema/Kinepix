import { readColor } from "./colors";
import { acquireSurface, releaseSurface, type Surface } from "./surface";
import { CopyCost } from "./worth";

/** A layer of cells of a `PixelGridEffect`, one array per property. */
export interface GridCells {
  readonly count: number;
  readonly gap: number;
  /** True when `x` and `y` change over time. */
  readonly moves?: boolean;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly size: Float32Array;
  readonly previousSize: Float32Array;
  readonly offsetX: Float32Array;
  readonly previousOffsetX: Float32Array;
  readonly offsetY: Float32Array;
  readonly previousOffsetY: Float32Array;
  readonly opacity: Float32Array;
  readonly previousOpacity: Float32Array;
  readonly color: Uint32Array;
  /** Extra height, in times the relief. Only used with a projection. */
  readonly lift?: Float32Array;
  readonly previousLift?: Float32Array;
  readonly colors: { readonly css: readonly string[] };
}

/** Perspective of the grid. Matches `PixelGridProjection` of `@kinepix/effects`. */
export interface GridProjection {
  centerX: number;
  centerY: number;
  screenX: number;
  screenY: number;
  sinX: number;
  cosX: number;
  sinY: number;
  cosY: number;
  distance: number;
  relief: number;
  shade: number;
  range: number;
}

export interface GridFrame {
  /** Position between the previous state and the current one, from 0 to 1. */
  alpha: number;
  minSize: number;
  /** Changes when the cells change, so that they are not sent again otherwise. */
  version: number;
  /** Null or missing when the grid is flat. */
  projection?: GridProjection | null;
}

export interface GridDrawer {
  /** Draws the layers in order. Returns false when it cannot: the caller must draw with Canvas 2D. */
  draw(context: CanvasRenderingContext2D, layers: readonly GridCells[], frame: GridFrame): boolean;
  /** What drew the last frame. */
  getBackend(): "webgl2" | "canvas2d";
  /** Frees the GPU memory. Drawing again gets it back. */
  dispose(): void;
}

export interface GridDrawerOptions {
  /**
   * Below this many cells Canvas 2D always draws, because copying the result costs more than
   * it saves. Default 1500; 0 uses WebGL2 whenever it can.
   */
  minCells?: number;
  /** Also use WebGL2 when there is no graphics card. Default false: Canvas 2D is faster there. */
  software?: boolean;
}

const DYNAMIC_FIELDS = [
  "size", "previousSize", "offsetX", "previousOffsetX", "offsetY", "previousOffsetY", "opacity", "previousOpacity", "color"
] as const;
const LIFT_FIELDS = ["lift", "previousLift"] as const;
/** Largest `lift` that a cell may have. */
const MAX_LIFT = 4;
const PALETTE_WIDTH = 256;

/**
 * Draws the cells of a `PixelGridEffect` with WebGL2: `effect.setDrawer(createGridDrawer())`.
 * The result is the same as with Canvas 2D, which takes over by itself when WebGL2 is not
 * available, while its context is lost, or when the grid is too small to benefit.
 */
export function createGridDrawer(options: GridDrawerOptions = {}): GridDrawer {
  return new WebGLGridDrawer(options);
}

/** What a layer has on the GPU, and what was sent last. */
interface LayerResources {
  vertexArray: WebGLVertexArrayObject;
  positions: WebGLBuffer;
  state: WebGLBuffer;
  x: Float32Array | null;
  version: number;
}

interface Resources {
  generation: number;
  palette: WebGLTexture;
  css: readonly string[] | null;
  colors: number;
  layers: LayerResources[];
}

class WebGLGridDrawer implements GridDrawer {
  private readonly minCells: number;
  private readonly software: boolean;
  private surface: Surface | null = null;
  private resources: Resources | null = null;
  private readonly copyCost = new CopyCost();
  private backend: "webgl2" | "canvas2d" = "canvas2d";

  constructor({ minCells = 1500, software = false }: GridDrawerOptions) {
    this.minCells = minCells;
    this.software = software;
  }

  /** Not public API. Lets the browser tests lose the shared context. */
  get [Symbol.for("@kinepix/gpu/internals")](): Surface | null {
    return this.surface;
  }

  getBackend(): "webgl2" | "canvas2d" {
    return this.backend;
  }

  draw(context: CanvasRenderingContext2D, layers: readonly GridCells[], frame: GridFrame): boolean {
    const count = layers.reduce((sum, layer) => sum + layer.count, 0);
    const drawn = count >= this.minCells && this.tryDraw(context, layers, frame);
    this.backend = drawn ? "webgl2" : "canvas2d";
    return drawn;
  }

  dispose(): void {
    const { surface, resources } = this;
    if (!surface) return;
    if (resources && surface.program && resources.generation === surface.generation) {
      for (const { vertexArray, positions, state } of resources.layers) {
        surface.gl.deleteVertexArray(vertexArray);
        surface.gl.deleteBuffer(positions);
        surface.gl.deleteBuffer(state);
      }
      surface.gl.deleteTexture(resources.palette);
    }
    this.resources = null;
    this.surface = null;
    releaseSurface();
  }

  private tryDraw(context: CanvasRenderingContext2D, layers: readonly GridCells[], frame: GridFrame): boolean {
    const { width, height } = context.canvas;
    if (width === 0 || height === 0) return false;
    if (this.minCells > 0 && !this.copyCost.isWorth(width * height, () => countDrawn(layers, frame.minSize))) return false;
    const matrix = context.getTransform();
    // Points are always upright squares. A rotated or mirrored grid stays on Canvas 2D
    if (matrix.b !== 0 || matrix.c !== 0 || matrix.a <= 0 || matrix.d <= 0) return false;

    this.surface ??= acquireSurface(this.software);
    const surface = this.surface;
    if (!surface?.program || surface.gl.isContextLost()) return false;
    // A cell can reach the whole gap, plus the pixels it only covers in part
    const gap = Math.max(...layers.map((layer) => layer.gap));
    const { projection } = frame;
    const enlargement = projection ? getLargestScale(projection, layers) : 1;
    const margin = Math.ceil(gap * enlargement * Math.max(matrix.a, matrix.d)) + 2;
    if (margin > surface.maxPointSize || !surface.fit(width, height)) return false;

    const { gl, program: { handle, uniforms } } = surface;
    const resources = this.getResources(surface);
    if (!resources) return false;
    this.sendColors(gl, resources, layers[0].colors.css);

    gl.useProgram(handle);
    // The grid takes the top left corner. The viewport is larger than it, because some GPUs
    // drop points whose center is outside.
    const bottom = surface.canvas.height - height;
    gl.viewport(-margin, bottom - margin, width + 2 * margin, height + 2 * margin);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, bottom, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, resources.palette);
    gl.uniform1i(uniforms.palette, 0);
    gl.uniform1f(uniforms.alpha, Math.max(0, Math.min(1, frame.alpha)));
    gl.uniform1f(uniforms.minSize, Math.max(0, frame.minSize));
    gl.uniform1f(uniforms.top, surface.canvas.height);
    gl.uniform3f(uniforms.view, width, height, margin);
    gl.uniform4f(uniforms.transform, matrix.a, matrix.d, matrix.e, matrix.f);
    gl.uniform1f(uniforms.relief, projection ? projection.relief : -1);
    if (projection) {
      const { centerX, centerY, screenX, screenY, sinX, cosX, sinY, cosY, distance, shade, range } = projection;
      gl.uniform4f(uniforms.origin, centerX, centerY, screenX, screenY);
      gl.uniform4f(uniforms.turn, sinX, cosX, sinY, cosY);
      gl.uniform3f(uniforms.lens, distance, shade, range);
    }
    for (const [i, cells] of layers.entries()) {
      const layer = (resources.layers[i] ??= createLayer(gl));
      gl.bindVertexArray(layer.vertexArray);
      sendCells(gl, layer, cells, frame.version);
      gl.uniform1f(uniforms.gap, cells.gap);
      gl.drawArrays(gl.POINTS, 0, cells.count);
    }
    gl.bindVertexArray(null);
    if (gl.isContextLost()) return false;

    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    const start = performance.now();
    context.drawImage(surface.canvas, 0, 0, width, height, 0, 0, width, height);
    this.copyCost.add(performance.now() - start);
    context.restore();
    return true;
  }

  private getResources(surface: Surface): Resources | null {
    if (this.resources?.generation === surface.generation) return this.resources;
    const { gl, generation } = surface;
    const palette = gl.createTexture();
    if (!palette) return null;
    gl.bindTexture(gl.TEXTURE_2D, palette);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.resources = { generation, palette, css: null, colors: 0, layers: [] };
    return this.resources;
  }

  private sendColors(gl: WebGL2RenderingContext, resources: Resources, css: readonly string[]): void {
    if (resources.css === css && resources.colors === css.length) return;
    const rows = Math.max(1, Math.ceil(css.length / PALETTE_WIDTH));
    const pixels = new Uint8Array(PALETTE_WIDTH * rows * 4);
    css.forEach((color, i) => pixels.set(readColor(color), i * 4));
    gl.bindTexture(gl.TEXTURE_2D, resources.palette);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PALETTE_WIDTH, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    resources.css = css;
    resources.colors = css.length;
  }
}

function createLayer(gl: WebGL2RenderingContext): LayerResources {
  // They are only null when the context is lost, and then every call on them is ignored
  return {
    vertexArray: gl.createVertexArray() as WebGLVertexArrayObject,
    positions: gl.createBuffer() as WebGLBuffer,
    state: gl.createBuffer() as WebGLBuffer,
    x: null,
    version: NaN
  };
}

/** Sends what changed since the last frame. Its vertex array must be bound. */
function sendCells(gl: WebGL2RenderingContext, layer: LayerResources, cells: GridCells, version: number): void {
  const bytes = cells.count * 4;
  const isNew = layer.x !== cells.x;
  const changed = isNew || layer.version !== version;

  if (isNew || (cells.moves && changed)) {
    gl.bindBuffer(gl.ARRAY_BUFFER, layer.positions);
    gl.bufferData(gl.ARRAY_BUFFER, bytes * 2, cells.moves ? gl.STREAM_DRAW : gl.STATIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, cells.x);
    gl.bufferSubData(gl.ARRAY_BUFFER, bytes, cells.y);
  }
  const bytesOfState = bytes * DYNAMIC_FIELDS.length;
  if (isNew) {
    for (const location of [0, 1]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 1, gl.FLOAT, false, 0, location * bytes);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, layer.state);
    DYNAMIC_FIELDS.forEach((field, i) => {
      gl.enableVertexAttribArray(i + 2);
      if (field === "color") gl.vertexAttribIPointer(i + 2, 1, gl.UNSIGNED_INT, 0, i * bytes);
      else gl.vertexAttribPointer(i + 2, 1, gl.FLOAT, false, 0, i * bytes);
    });
    LIFT_FIELDS.forEach((field, i) => {
      const location = i + 2 + DYNAMIC_FIELDS.length;
      if (cells[field]) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 1, gl.FLOAT, false, 0, bytesOfState + i * bytes);
      } else gl.disableVertexAttribArray(location); // reads as 0
    });
  }
  if (!changed) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, layer.state);
  // New storage every time: the GPU may still be drawing with the previous one
  gl.bufferData(gl.ARRAY_BUFFER, bytesOfState + (cells.lift ? bytes * LIFT_FIELDS.length : 0), gl.STREAM_DRAW);
  DYNAMIC_FIELDS.forEach((field, i) => gl.bufferSubData(gl.ARRAY_BUFFER, i * bytes, cells[field]));
  LIFT_FIELDS.forEach((field, i) => {
    const values = cells[field];
    if (values) gl.bufferSubData(gl.ARRAY_BUFFER, bytesOfState + i * bytes, values);
  });
  layer.x = cells.x;
  layer.version = version;
}

function countDrawn(layers: readonly GridCells[], minSize: number): number {
  let drawn = 0;
  for (const { count, size } of layers) {
    for (let i = 0; i < count; i++) if (size[i] > minSize) drawn++;
  }
  return drawn;
}

/** How much a cell can grow with the perspective: the closest point of the grid, at its highest. */
function getLargestScale(view: GridProjection, layers: readonly GridCells[]): number {
  const highest = view.relief * (layers.some(({ lift }) => lift) ? MAX_LIFT + 1 : 1);
  const height = view.centerY * Math.abs(view.sinX) + view.centerX * Math.abs(view.sinY) + highest;
  return view.distance / Math.max(view.distance * 0.1, view.distance - height);
}
