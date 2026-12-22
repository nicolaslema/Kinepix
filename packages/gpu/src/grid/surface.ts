import { createProgram, type Program } from "../gl/program";
import { CELL_FRAGMENT, CELL_VERTEX } from "./shaders";

/** Time without users before the graphics context is freed. React's StrictMode comes back at once. */
const RELEASE_DELAY_MS = 1000;

/**
 * The hidden WebGL2 canvas where every grid of the page is drawn, one at a time, before being
 * copied to its own canvas. Sharing it avoids the limit of contexts per page, and the grids
 * keep a normal 2D canvas they can fall back to at any moment.
 */
export class Surface {
  readonly canvas = document.createElement("canvas");
  readonly gl: WebGL2RenderingContext;
  readonly maxPointSize: number;
  readonly maxSize: number;
  /** Changes when the context is restored: everything created before is gone. */
  generation = 0;
  /** Null while the context is lost. */
  program: Program | null = null;

  constructor(software: boolean) {
    this.canvas.width = this.canvas.height = 1;
    const gl = this.canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      powerPreference: "high-performance",
      // Without a graphics card, Canvas 2D is as fast or faster
      failIfMajorPerformanceCaveat: !software
    });
    if (!gl) throw new Error("WebGL2 with a graphics card is not available.");
    this.gl = gl;
    this.maxPointSize = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array)[1];
    this.maxSize = Math.min(
      gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number,
      ...(gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array)
    );
    this.program = createProgram(gl, CELL_VERTEX, CELL_FRAGMENT);
    this.canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault(); // asks the browser to restore it
      this.program = null;
    });
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.generation++;
      try {
        this.program = createProgram(gl, CELL_VERTEX, CELL_FRAGMENT);
      } catch {
        this.program = null; // the grids go on with Canvas 2D
      }
    });
  }

  /** Only grows, because changing the size of a canvas is expensive. */
  fit(width: number, height: number): boolean {
    if (width > this.maxSize || height > this.maxSize) return false;
    if (width > this.canvas.width) this.canvas.width = width;
    if (height > this.canvas.height) this.canvas.height = height;
    // The browser may give less than asked when it is short of memory
    return this.gl.drawingBufferWidth === this.canvas.width && this.gl.drawingBufferHeight === this.canvas.height;
  }
}

let surface: Surface | null = null;
let users = 0;
let releaseTimer: ReturnType<typeof setTimeout> | undefined;
/** Set after a failure, so that not every grid tries again. */
const unavailable = { software: false, hardware: false };

export function acquireSurface(software: boolean): Surface | null {
  const kind = software ? "software" : "hardware";
  if (!surface) {
    if (unavailable[kind]) return null;
    try {
      surface = new Surface(software);
    } catch {
      unavailable[kind] = true;
      return null;
    }
  }
  clearTimeout(releaseTimer);
  users++;
  return surface;
}

export function releaseSurface(): void {
  users--;
  if (users > 0) return;
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => {
    surface?.gl.getExtension("WEBGL_lose_context")?.loseContext();
    surface = null;
  }, RELEASE_DELAY_MS);
}
