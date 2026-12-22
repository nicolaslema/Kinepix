import type { ShapePoints } from "../types";

export const STATE_FLOATS = 6; // position and velocity
const STATE_BYTES = STATE_FLOATS * 4;

/**
 * Owns the GPU buffers. Two state buffers alternate: one is read while the other is written.
 * Every pair of consecutive shapes has a vertex array per state buffer.
 */
export class Simulation {
  count = 0;
  private current = 0;
  private state: WebGLBuffer[] = [];
  private seeds: WebGLBuffer | null = null;
  private points: WebGLBuffer[] = [];
  private colors: WebGLBuffer[] = [];
  private vertexArrays: WebGLVertexArrayObject[][] = [];

  constructor(private readonly gl: WebGL2RenderingContext) {}

  /** Replaces the shapes. `initialState` and `seeds` restart the pixels; without them they carry on. */
  upload(shapes: readonly ShapePoints[], restart?: { state: Float32Array; seeds: Float32Array }): void {
    const { gl } = this;
    this.deleteShapes();
    this.points = shapes.map((shape) => this.createBuffer(shape.positions, gl.STATIC_DRAW));
    this.colors = shapes.map((shape) => this.createBuffer(shape.colors, gl.STATIC_DRAW));
    if (restart) {
      this.deleteState();
      this.state = [0, 1].map(() => this.createBuffer(restart.state, gl.DYNAMIC_COPY));
      this.seeds = this.createBuffer(restart.seeds, gl.STATIC_DRAW);
      this.count = restart.seeds.length;
      this.current = 0;
    }

    const pairs = Math.max(1, shapes.length - 1);
    this.vertexArrays = this.state.map((state) =>
      Array.from({ length: pairs }, (_, a) => this.createVertexArray(state, a, Math.min(a + 1, shapes.length - 1)))
    );
    gl.bindVertexArray(null);
  }

  /** Copies the state from the GPU. It waits for the GPU, so it is only for rare events. */
  readState(): Float32Array {
    const { gl } = this;
    const state = new Float32Array(this.count * STATE_FLOATS);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.state[this.current]);
    gl.getBufferSubData(gl.ARRAY_BUFFER, 0, state);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return state;
  }

  /** Runs the active program over every pixel and swaps the buffers. */
  advance(pair: number): void {
    const { gl } = this;
    const next = 1 - this.current;
    gl.bindBuffer(gl.ARRAY_BUFFER, null); // a buffer cannot be bound twice during feedback
    gl.bindVertexArray(this.vertexArrays[this.current][pair]);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.state[next]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    this.current = next;
  }

  draw(pair: number): void {
    this.gl.bindVertexArray(this.vertexArrays[this.current][pair]);
    this.gl.drawArrays(this.gl.POINTS, 0, this.count);
  }

  destroy(): void {
    this.deleteShapes();
    this.deleteState();
    this.count = 0;
  }

  private createVertexArray(state: WebGLBuffer, a: number, b: number): WebGLVertexArrayObject {
    const { gl } = this;
    const vertexArray = gl.createVertexArray();
    if (!vertexArray) throw new Error("WebGL2 could not create a vertex array.");
    gl.bindVertexArray(vertexArray);
    this.attribute(0, state, 3, gl.FLOAT, STATE_BYTES, 0);
    this.attribute(1, state, 3, gl.FLOAT, STATE_BYTES, 12);
    this.attribute(2, this.points[a], 4, gl.FLOAT, 0, 0);
    this.attribute(3, this.points[b], 4, gl.FLOAT, 0, 0);
    this.attribute(4, this.colors[a], 3, gl.UNSIGNED_BYTE, 4, 0);
    this.attribute(5, this.colors[b], 3, gl.UNSIGNED_BYTE, 4, 0);
    this.attribute(6, this.seeds, 1, gl.FLOAT, 0, 0);
    return vertexArray;
  }

  private attribute(
    location: number,
    buffer: WebGLBuffer | null,
    size: number,
    type: number,
    stride: number,
    offset: number
  ): void {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, type, type === gl.UNSIGNED_BYTE, stride, offset);
  }

  private createBuffer(data: ArrayBufferView, usage: number): WebGLBuffer {
    const { gl } = this;
    const buffer = gl.createBuffer();
    if (!buffer) throw new Error("WebGL2 could not create a buffer.");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return buffer;
  }

  private deleteShapes(): void {
    for (const vertexArray of this.vertexArrays.flat()) this.gl.deleteVertexArray(vertexArray);
    for (const buffer of [...this.points, ...this.colors]) this.gl.deleteBuffer(buffer);
    this.vertexArrays = [];
    this.points = [];
    this.colors = [];
  }

  private deleteState(): void {
    for (const buffer of this.state) this.gl.deleteBuffer(buffer);
    this.gl.deleteBuffer(this.seeds);
    this.state = [];
    this.seeds = null;
  }
}
