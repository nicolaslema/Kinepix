import { readColor } from "./colors";
import { acquireSurface, releaseSurface, type Surface } from "./surface";
import { CopyCost } from "./worth";

/** Cells of a `PixelGridEffect`, one array per property. */
export interface GridCells {
  readonly count: number;
  readonly gap: number;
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
  readonly colors: { readonly css: readonly string[] };
}

export interface GridFrame {
  /** Position between the previous state and the current one, from 0 to 1. */
  alpha: number;
  minSize: number;
  /** Changes when the cells change, so that they are not sent again otherwise. */
  version: number;
}

export interface GridDrawer {
  /** Returns false when it cannot draw: the caller must draw with Canvas 2D. */
  draw(context: CanvasRenderingContext2D, cells: GridCells, frame: GridFrame): boolean;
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
const PALETTE_WIDTH = 256;

/**
 * Draws the cells of a `PixelGridEffect` with WebGL2: `effect.setDrawer(createGridDrawer())`.
 * The result is the same as with Canvas 2D, which takes over by itself when WebGL2 is not
 * available, while its context is lost, or when the grid is too small to benefit.
 */
export function createGridDrawer(options: GridDrawerOptions = {}): GridDrawer {
  return new WebGLGridDrawer(options);
}

interface Resources {
  generation: number;
  vertexArray: WebGLVertexArrayObject;
  positions: WebGLBuffer;
  state: WebGLBuffer;
  palette: WebGLTexture;
}

class WebGLGridDrawer implements GridDrawer {
  private readonly minCells: number;
  private readonly software: boolean;
  private surface: Surface | null = null;
  private resources: Resources | null = null;
  private readonly copyCost = new CopyCost();
  private backend: "webgl2" | "canvas2d" = "canvas2d";
  private sent: { x: Float32Array | null; version: number; css: readonly string[] | null; colors: number } = {
    x: null, version: NaN, css: null, colors: 0
  };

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

  draw(context: CanvasRenderingContext2D, cells: GridCells, frame: GridFrame): boolean {
    const drawn = cells.count >= this.minCells && this.tryDraw(context, cells, frame);
    this.backend = drawn ? "webgl2" : "canvas2d";
    return drawn;
  }

  dispose(): void {
    const { surface, resources } = this;
    if (!surface) return;
    if (resources && surface.program && resources.generation === surface.generation) {
      surface.gl.deleteVertexArray(resources.vertexArray);
      surface.gl.deleteBuffer(resources.positions);
      surface.gl.deleteBuffer(resources.state);
      surface.gl.deleteTexture(resources.palette);
    }
    this.resources = null;
    this.surface = null;
    releaseSurface();
  }

  private tryDraw(context: CanvasRenderingContext2D, cells: GridCells, frame: GridFrame): boolean {
    const { width, height } = context.canvas;
    if (width === 0 || height === 0) return false;
    if (this.minCells > 0 && !this.copyCost.isWorth(width * height, () => countDrawn(cells, frame.minSize))) return false;
    const matrix = context.getTransform();
    // Points are always upright squares. A rotated or mirrored grid stays on Canvas 2D
    if (matrix.b !== 0 || matrix.c !== 0 || matrix.a <= 0 || matrix.d <= 0) return false;

    this.surface ??= acquireSurface(this.software);
    const surface = this.surface;
    if (!surface?.program || surface.gl.isContextLost()) return false;
    // A cell can reach the whole gap, plus the pixels it only covers in part
    const margin = Math.ceil(cells.gap * Math.max(matrix.a, matrix.d)) + 2;
    if (margin > surface.maxPointSize || !surface.fit(width, height)) return false;

    const { gl, program: { handle, uniforms } } = surface;
    const resources = this.getResources(surface);
    if (!resources) return false;

    gl.useProgram(handle);
    gl.bindVertexArray(resources.vertexArray);
    this.send(gl, resources, cells, frame.version);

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
    gl.uniform1f(uniforms.gap, cells.gap);
    gl.uniform1f(uniforms.minSize, Math.max(0, frame.minSize));
    gl.uniform1f(uniforms.top, surface.canvas.height);
    gl.uniform3f(uniforms.view, width, height, margin);
    gl.uniform4f(uniforms.transform, matrix.a, matrix.d, matrix.e, matrix.f);
    gl.drawArrays(gl.POINTS, 0, cells.count);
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
    const vertexArray = gl.createVertexArray();
    const positions = gl.createBuffer();
    const state = gl.createBuffer();
    const palette = gl.createTexture();
    if (!vertexArray || !positions || !state || !palette) return null;

    gl.bindTexture(gl.TEXTURE_2D, palette);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.sent = { x: null, version: NaN, css: null, colors: 0 };
    this.resources = { generation, vertexArray, positions, state, palette };
    return this.resources;
  }

  /** Sends what changed since the last frame. */
  private send(gl: WebGL2RenderingContext, resources: Resources, cells: GridCells, version: number): void {
    const { sent } = this;
    const bytes = cells.count * 4;

    if (sent.x !== cells.x) {
      gl.bindBuffer(gl.ARRAY_BUFFER, resources.positions);
      gl.bufferData(gl.ARRAY_BUFFER, bytes * 2, gl.STATIC_DRAW);
      [cells.x, cells.y].forEach((values, location) => {
        gl.bufferSubData(gl.ARRAY_BUFFER, location * bytes, values);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 1, gl.FLOAT, false, 0, location * bytes);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, resources.state);
      DYNAMIC_FIELDS.forEach((field, i) => {
        gl.enableVertexAttribArray(i + 2);
        if (field === "color") gl.vertexAttribIPointer(i + 2, 1, gl.UNSIGNED_INT, 0, i * bytes);
        else gl.vertexAttribPointer(i + 2, 1, gl.FLOAT, false, 0, i * bytes);
      });
    }

    if (sent.x !== cells.x || sent.version !== version) {
      gl.bindBuffer(gl.ARRAY_BUFFER, resources.state);
      // New storage every time: the GPU may still be drawing with the previous one
      gl.bufferData(gl.ARRAY_BUFFER, bytes * DYNAMIC_FIELDS.length, gl.STREAM_DRAW);
      DYNAMIC_FIELDS.forEach((field, i) => gl.bufferSubData(gl.ARRAY_BUFFER, i * bytes, cells[field]));
      sent.x = cells.x;
      sent.version = version;
    }

    const { css } = cells.colors;
    if (sent.css !== css || sent.colors !== css.length) {
      const rows = Math.max(1, Math.ceil(css.length / PALETTE_WIDTH));
      const pixels = new Uint8Array(PALETTE_WIDTH * rows * 4);
      css.forEach((color, i) => pixels.set(readColor(color), i * 4));
      gl.bindTexture(gl.TEXTURE_2D, resources.palette);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PALETTE_WIDTH, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      sent.css = css;
      sent.colors = css.length;
    }
  }
}

function countDrawn(cells: GridCells, minSize: number): number {
  let drawn = 0;
  for (let i = 0; i < cells.count; i++) if (cells.size[i] > minSize) drawn++;
  return drawn;
}
