/** Copies below this are so cheap that WebGL2 always pays off. */
const CHEAP_COPY_MS = 2;
/** Measured for fillRect in Chrome and Firefox on a desktop. */
const CANVAS_MS_PER_CELL = 0.0004;
const SAMPLES = 5;
const FRAMES_BETWEEN_CHECKS = 60;

/**
 * Decides if WebGL2 pays off for a grid. Copying its result to the grid's canvas is almost
 * free in Chrome, but Firefox may read it back to the CPU, which takes longer than drawing a
 * few cells with Canvas 2D.
 */
export class CopyCost {
  private area = 0;
  private samples: number[] = [];
  private cost = 0;
  private frames = 0;
  private worth = true;

  /** `countDrawn` counts the cells in view; it only runs now and then, and if copies are slow. */
  isWorth(area: number, countDrawn: () => number): boolean {
    if (area !== this.area) {
      this.area = area;
      this.samples = [];
      this.worth = true;
    }
    if (this.samples.length < SAMPLES || this.cost < CHEAP_COPY_MS) return true;
    if (this.frames++ % FRAMES_BETWEEN_CHECKS === 0) {
      const canvas = countDrawn() * CANVAS_MS_PER_CELL;
      // Some distance between both limits, so that it does not go back and forth
      this.worth = canvas > this.cost * (this.worth ? 0.8 : 1.25);
    }
    return this.worth;
  }

  add(milliseconds: number): void {
    if (this.samples.length >= SAMPLES) return;
    this.samples.push(milliseconds);
    this.cost = [...this.samples].sort((a, b) => a - b)[this.samples.length >> 1];
    this.frames = 0;
  }
}
