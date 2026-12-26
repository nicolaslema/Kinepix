import { InfluenceManager } from "../../../influences/InfluenceManager";
import { MaskInfluence } from "../../../influences/Masks/MaskInfluence";
import { BlendMode, Influence } from "../../../influences/Influence";
import { clamp } from "../../../utils/math";
import { getBreathFactor, PixelCellBuffer } from "./cell-buffer";
import { LIFT } from "./projection";
import { DEFAULT_PIXEL_GRID_RUNTIME_TUNING } from "./runtime-tuning";

/** A mask, with the blend mode of the step that uses it: the same mask can be in both steps. */
export interface TravelMask {
  influence: MaskInfluence;
  blendMode: BlendMode;
}

export interface TravelGrid {
  buffer: PixelCellBuffer;
  columns: number;
  rows: number;
}

/** What the rest of the grid must know when a pixel leaves a cell or lands on one. */
export interface TravelEvents {
  onLeave(index: number): void;
  onLand(index: number): void;
}

type Travelers = PixelCellBuffer & Required<Pick<PixelCellBuffer, "lift" | "previousLift">>;

interface TravelOptions {
  from: TravelMask[];
  to: TravelMask[];
  durationMs: number;
  seed: number;
  getGrid(): TravelGrid;
  events: TravelEvents;
}

/** Share of the duration that a pixel spends in the air. The rest is spent leaving in turns. */
const FLIGHT = 0.6;

/**
 * Moves the lit cells of one mask to the ones of another. The pixels in the air are a layer of
 * their own over the grid: each one leaves a cell, which goes out, and lights the cell where it
 * lands, which keeps its color. So nothing jumps at the start or at the end, and whatever is
 * under the masks, like noise, is not disturbed.
 *
 * To the rest of the runtime it is the mask on screen: `getInfluence` gives the cells that
 * have not left yet and the ones where a pixel has landed.
 */
export class TravelTransition extends MaskInfluence {
  /** Pixels in the air. Their size is 0 before they leave and after they land. */
  travelers!: Travelers;

  private time = 0;
  private grid!: TravelGrid;
  /** Size each cell must have now, by cell. */
  private settled!: Float32Array;
  /** The same before any pixel leaves. */
  private initial!: Float32Array;
  private arrivalSize!: Float32Array;
  private departureSize!: Float32Array;
  private left!: Uint8Array;
  private landed!: Uint8Array;

  // By traveler
  private source!: Uint32Array;
  private target!: Uint32Array;
  private delay!: Float32Array;
  private bend!: Float32Array;
  private endSize!: Float32Array;
  private baseX!: Float32Array;
  private baseY!: Float32Array;
  private done!: Uint8Array;
  private first!: Uint8Array;

  private preparation: Generator<void> | null;
  /** To notice that a mask changed after measuring it. */
  private measuredVersions = "";

  /** Call `prepareNext` on the frames before it starts, or `finishPreparing` to start at once. */
  constructor(private readonly options: TravelOptions) {
    super(0, 0, 1);
    this.preparation = this.prepare();
  }

  /** Does a part of the preparation, which as a whole would delay a frame. */
  prepareNext(): void {
    if (this.preparation?.next().done) this.preparation = null;
  }

  finishPreparing(): void {
    if (this.measuredVersions !== this.getMaskVersions()) this.preparation = this.prepare();
    while (this.preparation) this.prepareNext();
  }

  private getMaskVersions(): string {
    return [...this.options.from, ...this.options.to].map(({ influence }) => (influence as Influence).getVersion?.() ?? 0).join();
  }

  override update(delta: number): void {
    this.time += delta;
    this.advance(true);
  }

  override isAlive(): boolean {
    return this.time < this.options.durationMs;
  }

  /** Starts again from the current grid and masks, at the same moment of the transition. */
  refresh(): void {
    this.preparation = this.prepare();
    this.finishPreparing();
    this.advance(false);
  }

  /** Continues a transition that was in progress in another grid or with other options. */
  resume(time: number): void {
    this.time = time;
    this.refresh();
  }

  /** Moves to another moment, in any direction. */
  seek(time: number): void {
    if (time === this.time) return;
    const goesBack = time < this.time;
    this.time = time;
    if (goesBack) this.rewind();
    else this.advance(true);
  }

  /** Takes pixels back to the cells they left, at an earlier moment. */
  private rewind(): void {
    const { buffer } = this.grid;
    const { left, landed, source, target, travelers } = this;
    const [hadLeft, hadLanded] = [left.slice(), landed.slice()];
    this.settled.set(this.initial);
    left.fill(0);
    landed.fill(0);
    this.done.fill(0);
    this.advance(false);
    for (let k = 0; k < source.length; k++) {
      const [i, j] = [source[k], target[k]];
      if (hadLanded[j] && !landed[j]) {
        hadLanded[j] = 0;
        buffer.size[j] = 0; // its pixel is in the air again
      }
      if (!hadLeft[i] || left[i]) continue;
      hadLeft[i] = 0;
      buffer.size[i] = this.departureSize[i];
      buffer.baseColor[i] = travelers.baseColor[k];
    }
  }

  override getInfluence(x: number, y: number, maxSize: number): number {
    const { rows, columns, buffer } = this.grid;
    const column = Math.round(x / buffer.gap);
    const row = Math.round(y / buffer.gap);
    if (column < 0 || row < 0 || column >= columns || row >= rows) return 0;
    return (this.settled[column * rows + row] / buffer.maxSize) * maxSize;
  }

  /** Lights the cells that are part of a mask. Call it after the influences. */
  applyTo(buffer: PixelCellBuffer): void {
    const { settled } = this;
    for (let i = 0; i < settled.length; i++) {
      if (settled[i] > buffer.targetSize[i]) buffer.targetSize[i] = settled[i];
    }
  }

  protected onUpdate(): void {}
  protected generateMask(): void {}

  private *prepare(): Generator<void> {
    const { from, to, durationMs, seed, getGrid } = this.options;
    this.measuredVersions = this.getMaskVersions();
    this.grid = getGrid();
    const { buffer } = this.grid;
    this.width = this.grid.columns * buffer.gap;
    this.height = this.grid.rows * buffer.gap;
    this.setCenter(this.width / 2, this.height / 2);

    this.settled = this.measure(from);
    yield;
    this.arrivalSize = this.measure(to);
    yield;
    this.departureSize = this.settled.slice();
    this.left = new Uint8Array(buffer.count);
    this.landed = new Uint8Array(buffer.count);

    const visible = Math.max(0.5, buffer.maxSize * 0.08);
    let sources = this.listCells(this.settled, visible, seed);
    yield;
    let targets = this.listCells(this.arrivalSize, visible, seed + 1);
    yield;
    // The faint edge of the first mask does not travel: it just fades
    for (let i = 0; i < buffer.count; i++) if (this.settled[i] <= visible) this.settled[i] = 0;
    // From nothing or to nothing, pixels grow or shrink where they are
    const [grows, shrinks] = [sources.length === 0, targets.length === 0];
    if (grows) sources = targets;
    if (shrinks) targets = sources;

    const count = Math.max(sources.length, targets.length);
    this.source = new Uint32Array(count);
    this.target = new Uint32Array(count);
    this.delay = new Float32Array(count);
    this.bend = new Float32Array(count);
    this.endSize = new Float32Array(count);
    this.baseX = new Float32Array(count);
    this.baseY = new Float32Array(count);
    this.done = new Uint8Array(count);
    this.first = new Uint8Array(count);
    this.travelers = createLooseCells(count, buffer);

    const taken = new Uint8Array(buffer.count);
    for (let k = 0; k < count; k++) {
      // Both lists go from left to right, so neighbors stay together like a flock
      const i = sources[Math.floor((k * sources.length) / count)];
      const j = targets[Math.floor((k * targets.length) / count)];
      this.source[k] = i;
      this.target[k] = j;
      // Several pixels can share the cell they leave, and must do it at the same time
      const turn = 0.55 * (k / count) + 0.45 * hash(i, seed);
      this.delay[k] = (sources.length === count ? turn : 0.55 * (i / buffer.count) + 0.45 * hash(i, seed)) * (1 - FLIGHT) * durationMs;
      const wave = Math.sin((buffer.y[i] / Math.max(1, this.height)) * Math.PI * 2 + seed);
      this.bend[k] = wave * 0.16 + (hash(k, seed + 2) - 0.5) * 0.24;
      // Only one pixel lights each cell. The spare ones shrink on the way
      this.first[k] = taken[j] || shrinks ? 0 : 1;
      this.endSize[k] = this.first[k] ? this.arrivalSize[j] : 0;
      taken[j] = 1;

      this.travelers.baseColor[k] = this.travelers.color[k] = buffer.baseColor[i];
      this.travelers.breathPhase[k] = buffer.breathPhase[i];
      this.travelers.breathOffset[k] = buffer.breathOffset[i];
    }
    if (grows) this.departureSize.fill(0);
    this.initial = this.settled.slice();
  }

  /** Size of every cell with only these masks, exactly like the grid would compute it. */
  private measure(masks: TravelMask[]): Float32Array {
    const { buffer, columns, rows } = this.grid;
    const targetSize = new Float32Array(buffer.count);
    const manager = new InfluenceManager(buffer.gap, columns, rows, DEFAULT_PIXEL_GRID_RUNTIME_TUNING);
    const current = masks.map(({ influence }) => influence.blendMode);
    for (const { influence, blendMode } of masks) {
      influence.blendMode = blendMode;
      manager.add(influence);
    }
    manager.apply({ ...buffer, targetSize }, (x, y) => x * rows + y);
    masks.forEach(({ influence }, i) => { influence.blendMode = current[i]; });
    return targetSize;
  }

  /** Cells over a size, from left to right with some disorder. */
  private listCells(sizes: Float32Array, minSize: number, seed: number): Uint32Array {
    const { buffer } = this.grid;
    const spread = Math.max(buffer.gap * 4, this.width * 0.08);
    // Position and index in one number: sorting plain numbers is much faster
    const keys: number[] = [];
    for (let i = 0; i < sizes.length; i++) {
      if (sizes[i] <= minSize) continue;
      keys.push(Math.round((buffer.x[i] + hash(i, seed) * spread) * 16) * INDEX_RANGE + i);
    }
    return Uint32Array.from(Float64Array.from(keys).sort(), (key) => key % INDEX_RANGE);
  }

  /** `live` is false to jump to a moment, without touching the cells that are on screen. */
  private advance(live: boolean): void {
    const { buffer } = this.grid;
    const { travelers, source, target, delay, done, left, landed } = this;
    const flight = FLIGHT * this.options.durationMs;

    for (let k = 0; k < source.length; k++) {
      travelers.previousSize[k] = travelers.size[k];
      travelers.previousOpacity[k] = travelers.opacity[k];
      travelers.previousLift[k] = travelers.lift[k];
      const elapsed = this.time - delay[k];
      if (done[k]) {
        // Its cell is lit since the previous step
        travelers.size[k] = travelers.targetSize[k] = travelers.previousSize[k] = 0;
        continue;
      }
      if (elapsed < 0) continue;

      const i = source[k];
      const j = target[k];
      if (!left[i]) {
        left[i] = 1;
        if (live && this.departureSize[i] > 0) this.departureSize[i] = buffer.size[i];
        if (!landed[i]) {
          this.settled[i] = 0;
          if (live && this.departureSize[i] > 0) buffer.size[i] = 0;
          if (live) this.options.events.onLeave(i);
        }
      }

      const p = Math.min(1, elapsed / flight);
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const dx = buffer.x[j] - buffer.x[i];
      const dy = buffer.y[j] - buffer.y[i];
      const side = Math.sin(Math.PI * eased) * this.bend[k];
      this.baseX[k] = buffer.x[i] + dx * eased - dy * side;
      this.baseY[k] = buffer.y[i] + dy * eased + dx * side;
      travelers.lift[k] = Math.sin(Math.PI * eased) * LIFT * (0.4 + 0.6 * hash(k, this.options.seed + 3));
      const size = this.departureSize[i] + (this.endSize[k] - this.departureSize[i]) * eased;
      travelers.targetSize[k] = size;

      if (p < 1) continue;
      done[k] = 1;
      if (!this.first[k]) continue;
      landed[j] = 1;
      this.settled[j] = Math.max(this.settled[j], this.arrivalSize[j]);
      if (!live) continue;
      if (size > buffer.size[j]) buffer.size[j] = size;
      buffer.baseColor[j] = travelers.baseColor[k];
      buffer.breathPhase[j] = travelers.breathPhase[k];
      buffer.breathOffset[j] = travelers.breathOffset[k];
      this.options.events.onLand(j);
    }
  }

  /**
   * Places the pixels in the air. `react` can move, resize or fade them, writing on the same
   * fields as with the cells of the grid.
   */
  place(react: (travelers: PixelCellBuffer) => void): void {
    const { travelers, baseX, baseY, delay } = this;
    const count = travelers.count;
    // Where each one was, to interpolate between both positions when drawing
    for (let k = 0; k < count; k++) {
      travelers.previousOffsetX[k] = travelers.x[k] + travelers.offsetX[k] - baseX[k];
      travelers.previousOffsetY[k] = travelers.y[k] + travelers.offsetY[k] - baseY[k];
      travelers.x[k] = baseX[k];
      travelers.y[k] = baseY[k];
    }
    travelers.offsetX.fill(0);
    travelers.offsetY.fill(0);
    travelers.opacity.fill(1);
    travelers.color.set(travelers.baseColor);
    react(travelers);

    for (let k = 0; k < count; k++) {
      const waiting = this.time < delay[k];
      const size = waiting ? 0 : travelers.targetSize[k];
      travelers.size[k] = size;
      if (waiting || travelers.previousSize[k] > 0) continue;
      // First step in the air, on the spot of its cell
      travelers.previousSize[k] = size;
      travelers.previousOffsetX[k] = travelers.offsetX[k];
      travelers.previousOffsetY[k] = travelers.offsetY[k];
      travelers.previousOpacity[k] = travelers.opacity[k];
    }
  }
}

const INDEX_RANGE = 2 ** 24;

function createLooseCells(count: number, { gap, maxSize, colors }: PixelCellBuffer): Travelers {
  const floats = (): Float32Array => new Float32Array(count);
  return {
    count, gap, maxSize, colors,
    moves: true,
    x: floats(), y: floats(),
    size: floats(), previousSize: floats(), targetSize: floats(),
    offsetX: floats(), previousOffsetX: floats(), offsetY: floats(), previousOffsetY: floats(),
    opacity: floats().fill(1), previousOpacity: floats().fill(1),
    lift: floats(), previousLift: floats(),
    breathPhase: floats(), breathOffset: floats(),
    color: new Uint32Array(count), baseColor: new Uint32Array(count)
  };
}

/** Always the same number from 0 to 1 for the same input. */
function hash(index: number, seed: number): number {
  let value = Math.imul(index ^ (seed * 0x9e3779b1), 0x27d4eb2d);
  value = Math.imul(value ^ (value >>> 15), 0x85ebca6b);
  return ((value ^ (value >>> 13)) >>> 0) / 4294967296;
}

/** Breathing of pixels in the air: like the cells of a mask, with full influence. */
export function breatheTravelers(
  travelers: PixelCellBuffer,
  time: number,
  options: { speed: number; strength: number; minOpacity: number; maxOpacity: number }
): void {
  const min = clamp(options.minOpacity, 0, 1);
  const max = clamp(options.maxOpacity, min, 1);
  const strength = clamp(options.strength, 0, 1);
  for (let k = 0; k < travelers.count; k++) {
    if (travelers.targetSize[k] <= 0) continue;
    const wave = clamp(getBreathFactor(travelers, k, time, Math.max(0, options.speed)) * 0.65 + 0.175, 0, 1);
    travelers.opacity[k] = 1 + (min + (max - min) * wave - 1) * strength;
  }
}
