import { MaskInfluence } from "../../../influences/Masks/MaskInfluence";
import { MaskTimelineTransitionMode } from "../types";

const transitionArrayPool = new Map<number, Float32Array[]>();
let transitionArrayAllocations = 0;

function acquireTransitionArray(size: number): Float32Array {
  const bucket = transitionArrayPool.get(size);
  if (bucket && bucket.length > 0) {
    return bucket.pop() as Float32Array;
  }
  transitionArrayAllocations++;
  return new Float32Array(size);
}

function releaseTransitionArray(buffer: Float32Array): void {
  const size = buffer.length;
  let bucket = transitionArrayPool.get(size);
  if (!bucket) {
    bucket = [];
    transitionArrayPool.set(size, bucket);
  }
  bucket.push(buffer);
}

export function resetTimelineTransitionArrayPoolForTests(): void {
  transitionArrayPool.clear();
  transitionArrayAllocations = 0;
}

export function getTimelineTransitionArrayPoolStats(): {
  allocations: number;
  cachedArrays: number;
  buckets: number;
} {
  let cachedArrays = 0;
  for (const bucket of transitionArrayPool.values()) {
    cachedArrays += bucket.length;
  }
  return {
    allocations: transitionArrayAllocations,
    cachedArrays,
    buckets: transitionArrayPool.size
  };
}

export class TimelineTransitionMaskInfluence extends MaskInfluence {
  private time = 0;
  private t = 0;
  private finished = false;
  private readonly durationMsSafe: number;
  private sourceA: Float32Array;
  private sourceB: Float32Array;
  private dissolveThresholds: Float32Array | null;
  private sampleOriginX: number;
  private sampleOriginY: number;
  private resourcesReleased = false;

  constructor(
    private readonly maskA: MaskInfluence,
    private readonly maskB: MaskInfluence,
    durationMs: number,
    private readonly mode: MaskTimelineTransitionMode,
    private readonly seed: number
  ) {
    const { minX, minY, width, height } = getUnionArea(maskA, maskB);

    super(minX + width * 0.5, minY + height * 0.5, 1);

    this.width = width;
    this.height = height;
    this.sampleOriginX = minX;
    this.sampleOriginY = minY;
    this.buffer = acquireTransitionArray(this.width * this.height);
    this.durationMsSafe = Math.max(1, durationMs);
    this.sourceA = acquireTransitionArray(this.buffer.length);
    this.sourceB = acquireTransitionArray(this.buffer.length);
    this.sampleMaskInWorldSpace(this.maskA, this.sourceA);
    this.sampleMaskInWorldSpace(this.maskB, this.sourceB);
    this.dissolveThresholds = this.mode === "dissolve"
      ? acquireTransitionArray(this.buffer.length)
      : null;
    if (this.dissolveThresholds) {
      fillThresholds(this.dissolveThresholds, this.seed);
    }
  }

  /** Samples both masks again after they moved or changed, keeping the transition progress. */
  refresh(): void {
    if (this.resourcesReleased) return;
    const { minX, minY, width, height } = getUnionArea(this.maskA, this.maskB);
    this.setCenter(minX + width * 0.5, minY + height * 0.5);
    this.sampleOriginX = minX;
    this.sampleOriginY = minY;
    this.width = width;
    this.height = height;

    const length = width * height;
    if (length !== this.buffer.length) {
      releaseTransitionArray(this.buffer);
      releaseTransitionArray(this.sourceA);
      releaseTransitionArray(this.sourceB);
      this.buffer = acquireTransitionArray(length);
      this.sourceA = acquireTransitionArray(length);
      this.sourceB = acquireTransitionArray(length);
      if (this.dissolveThresholds) {
        releaseTransitionArray(this.dissolveThresholds);
        this.dissolveThresholds = acquireTransitionArray(length);
        fillThresholds(this.dissolveThresholds, this.seed);
      }
    }
    this.sampleMaskInWorldSpace(this.maskA, this.sourceA);
    this.sampleMaskInWorldSpace(this.maskB, this.sourceB);
    this.writeBlend();
  }

  override update(delta: number): void {
    if (this.finished) return;

    this.time += delta;
    this.t = Math.min(1, this.time / this.durationMsSafe);
    this.writeBlend();

    if (this.t >= 1) {
      this.finished = true;
    }
  }

  private writeBlend(): void {
    const buffer = this.buffer;
    const sourceA = this.sourceA;
    const sourceB = this.sourceB;

    if (this.mode === "dissolve" && this.dissolveThresholds) {
      const thresholds = this.dissolveThresholds;
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] = thresholds[i] <= this.t ? sourceB[i] : sourceA[i];
      }
    } else {
      const blend = this.mode === "morph"
        ? this.t * this.t * (3 - 2 * this.t)
        : this.t;
      const invBlend = 1 - blend;
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] = sourceA[i] * invBlend + sourceB[i] * blend;
      }
    }
  }

  protected onUpdate(delta: number): void {
    void delta;
  }

  protected generateMask(): void {}

  override isAlive(): boolean {
    return !this.finished;
  }

  releaseResources(): void {
    if (this.resourcesReleased) return;
    releaseTransitionArray(this.buffer);
    releaseTransitionArray(this.sourceA);
    releaseTransitionArray(this.sourceB);
    if (this.dissolveThresholds) {
      releaseTransitionArray(this.dissolveThresholds);
      this.dissolveThresholds = null;
    }
    this.resourcesReleased = true;
  }

  private sampleMaskInWorldSpace(mask: MaskInfluence, target: Float32Array): void {
    const source = mask.getBuffer();
    const sourceWidth = mask.getWidth();
    const sourceHeight = mask.getHeight();

    if (sourceWidth <= 0 || sourceHeight <= 0 || source.length === 0) {
      target.fill(0);
      return;
    }

    let write = 0;
    for (let y = 0; y < this.height; y++) {
      const worldY = this.sampleOriginY + y + 0.5;
      for (let x = 0; x < this.width; x++) {
        const worldX = this.sampleOriginX + x + 0.5;
        target[write++] = mask.getInfluence(worldX, worldY, 1);
      }
    }
  }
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

function fillThresholds(buffer: Float32Array, seed: number): void {
  for (let i = 0; i < buffer.length; i++) {
    buffer[i] = hash01(i, seed);
  }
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
