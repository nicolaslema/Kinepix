export type Vec2 = readonly [number, number];
/** Red, green and blue, from 0 to 255. */
export type Rgb = readonly [number, number, number];

export interface ShapePoints {
  /** x, y, z and size per point. y goes from -1 to 1; x, from -aspect to aspect. */
  positions: Float32Array;
  /** r, g, b, a per point. */
  colors: Uint8Array;
}

export interface ShapeContext {
  /** Points the shape must return. */
  count: number;
  /** Canvas width / height. */
  aspect: number;
  random: () => number;
}

export interface ShapeMotion {
  /** Response to the pointer, in radians, around the vertical and horizontal axes. */
  tilt?: Vec2;
  /** Radians per second around the vertical axis. */
  spin?: number;
  /** Fixed inclination, in radians. */
  pitch?: number;
  /** Moves the points up and down like a sea. */
  waves?: boolean;
  /** Varies the size of the pixels over time. */
  breathe?: boolean;
}

export interface Shape {
  /**
   * Returns exactly `context.count` points. Their order decides which pixel goes where:
   * use `ShapeBuilder.pack` so that neighbors travel together.
   */
  build(context: ShapeContext): ShapePoints;
  /**
   * Same result as `build`, pausing at each `yield`. When present, the field uses it to
   * spread the work over several frames while the previous shapes stay in motion.
   */
  buildSteps?(context: ShapeContext): Generator<void, ShapePoints>;
  /**
   * Prepares what `build` needs, such as a font or an image. Returns `undefined` when it is
   * already available. If it rejects, the field reports it and keeps the previous shape.
   */
  load?(): Promise<void> | undefined;
  motion?: ShapeMotion;
}

export interface PixelFieldOptions {
  canvas: HTMLCanvasElement;
  /** At least one. */
  shapes: readonly Shape[];
  /** Progress to start at, so that the pixels appear next to the right shape. Default `0`. */
  progress?: number;
  /** Number of pixels. Default `80000`. */
  count?: number;
  /** Hexadecimal color, also used for the fog. Default `"#000000"`. */
  background?: string;
  /** Upper limit for `devicePixelRatio`. Default `2`. */
  maxPixelRatio?: number;
  /** Default `Math.random`. */
  random?: () => number;
  /** Default `"auto"`, which follows `prefers-reduced-motion`. */
  reducedMotion?: "auto" | "always" | "never";
  /**
   * Lowers the pixel count in steps when the frame rate stays low. It never raises it again,
   * except once if lowering it did not help. Default `true`; `setCount` turns it off.
   */
  adaptive?: boolean;
  onQualityChange?: (count: number) => void;
  /** A shape failed to load or build, or the graphics context could not be recovered. */
  onError?: (error: Error) => void;
}

export interface PixelFieldStats {
  count: number;
  fps: number;
  /** JavaScript time per frame. */
  scriptMs: number;
}

export interface PixelField {
  /** From 0 to `shapes.length - 1`. Whole numbers are finished shapes. */
  setProgress(value: number): void;
  /** CSS pixels relative to the canvas; `null` when the pointer leaves. */
  setPointer(point: Vec2 | null): void;
  /** Sends a ring outwards from a point, in CSS pixels relative to the canvas. */
  pulse(point: Vec2): void;
  setShapes(shapes: readonly Shape[]): void;
  setCount(count: number): void;
  /** Canvas size in CSS pixels. */
  resize(width: number, height: number): void;
  /** The loop also pauses by itself while the page is hidden or the canvas is out of view. */
  start(): void;
  stop(): void;
  destroy(): void;
  getStats(): PixelFieldStats;
}
