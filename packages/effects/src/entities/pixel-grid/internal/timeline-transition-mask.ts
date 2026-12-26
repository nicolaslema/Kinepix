import { nextInfluenceVersion } from "../../../influences/Influence";
import { MaskInfluence } from "../../../influences/Masks/MaskInfluence";
import { MaskTimelineTransitionMode } from "../types";

/**
 * Goes from one mask to another. It mixes them where a cell asks, so its cost depends on the
 * cells and not on the size of the masks. Reading a detailed image is slow, and masks do not
 * change during a transition, so what each cell reads is kept until `refresh`.
 */
export class TimelineTransitionMaskInfluence extends MaskInfluence {
  /** Whether time passes. The state machine stops it when the sequence is paused. */
  isRunning: () => boolean = () => true;

  private time = 0;
  private readonly durationMs: number;
  private minX = 0;
  private minY = 0;
  private firstColumn = 0;
  private firstRow = 0;
  private rows = 0;
  /** What each cell read from each mask, at size 1. NaN until it is read. */
  private readsA = new Float32Array(0);
  private readsB = new Float32Array(0);

  constructor(
    private readonly maskA: MaskInfluence,
    private readonly maskB: MaskInfluence,
    durationMs: number,
    private readonly mode: MaskTimelineTransitionMode,
    private readonly seed: number,
    private readonly gap = 1
  ) {
    super(0, 0, 1);
    this.durationMs = Math.max(1, durationMs);
    this.refresh();
  }

  /** Follows both masks after they moved or changed, keeping the transition progress. */
  refresh(): void {
    const { minX, minY, width, height } = getUnionArea(this.maskA, this.maskB);
    this.minX = minX;
    this.minY = minY;
    this.width = width;
    this.height = height;
    this.setCenter(minX + width * 0.5, minY + height * 0.5);

    this.firstColumn = Math.floor(minX / this.gap);
    this.firstRow = Math.floor(minY / this.gap);
    this.rows = Math.ceil((minY + height) / this.gap) - this.firstRow + 1;
    const columns = Math.ceil((minX + width) / this.gap) - this.firstColumn + 1;
    this.readsA = new Float32Array(columns * this.rows).fill(NaN);
    this.readsB = new Float32Array(columns * this.rows).fill(NaN);
  }

  override update(delta: number): void {
    if (this.isRunning()) this.time += delta;
  }

  /** Jumps to a moment, in any direction. */
  seek(time: number): void {
    if (time === this.time) return;
    this.time = time;
    this.touch();
  }

  /** Stopped, it only changes when something moves it. */
  getVersion(): number {
    return this.isRunning() ? nextInfluenceVersion() : this.version;
  }

  protected onUpdate(): void {}

  protected generateMask(): void {}

  override isAlive(): boolean {
    return this.time < this.durationMs;
  }

  override getInfluence(x: number, y: number, maxSize: number): number {
    const column = Math.floor(x - this.minX);
    const row = Math.floor(y - this.minY);
    if (column < 0 || row < 0 || column >= this.width || row >= this.height) return 0;

    const t = Math.min(1, this.time / this.durationMs);
    const cell = this.getCell(x, y);
    const pixelX = this.minX + column + 0.5;
    const pixelY = this.minY + row + 0.5;
    if (this.mode === "dissolve") {
      const changed = hash01(row * this.width + column, this.seed) <= t;
      return maxSize * (changed
        ? read(this.maskB, this.readsB, cell, pixelX, pixelY)
        : read(this.maskA, this.readsA, cell, pixelX, pixelY));
    }
    const blend = this.mode === "morph" ? t * t * (3 - 2 * t) : t;
    return maxSize * (
      read(this.maskA, this.readsA, cell, pixelX, pixelY) * (1 - blend) +
      read(this.maskB, this.readsB, cell, pixelX, pixelY) * blend
    );
  }

  /** Place of a cell in what was read, or -1 for a point that is not the corner of one. */
  private getCell(x: number, y: number): number {
    const column = Math.round(x / this.gap);
    const row = Math.round(y / this.gap);
    if (Math.abs(x - column * this.gap) > 0.001 || Math.abs(y - row * this.gap) > 0.001) return -1;
    return (column - this.firstColumn) * this.rows + row - this.firstRow;
  }
}

function read(mask: MaskInfluence, reads: Float32Array, cell: number, x: number, y: number): number {
  if (cell < 0) return mask.getInfluence(x, y, 1);
  if (Number.isNaN(reads[cell])) reads[cell] = mask.getInfluence(x, y, 1);
  return reads[cell];
}

function getUnionArea(
  maskA: MaskInfluence,
  maskB: MaskInfluence
): { minX: number; minY: number; width: number; height: number } {
  const boundsA = maskA.getBounds();
  const boundsB = maskB.getBounds();
  const minX = Math.min(boundsA.minX, boundsB.minX);
  const maxX = Math.max(boundsA.maxX, boundsB.maxX);
  const minY = Math.min(boundsA.minY, boundsB.minY);
  const maxY = Math.max(boundsA.maxY, boundsB.maxY);
  return {
    minX,
    minY,
    width: Math.max(1, Math.ceil(maxX - minX)),
    height: Math.max(1, Math.ceil(maxY - minY))
  };
}

function hash01(index: number, seed: number): number {
  let value = index ^ seed;
  value = (value ^ 61) ^ (value >>> 16);
  value = value + (value << 3);
  value = value ^ (value >>> 4);
  value = Math.imul(value, 0x27d4eb2d);
  value = value ^ (value >>> 15);
  return (value >>> 0) / 4294967295;
}
