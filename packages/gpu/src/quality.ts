const MIN_FPS = 45;
const SLOW_WINDOWS = 3;
const STEPS = [1, 0.6, 0.35, 0.2];
const MIN_COUNT = 10_000;
/** A lower count must raise the fps at least this much to be worth it. */
const MIN_GAIN = 1.1;

/**
 * Decides when to lower the pixel count. It only goes down, so it cannot swing between
 * levels. If a step does not help, something else limits the frame rate (a 30 Hz screen, a
 * busy page): it goes back one step and stops adjusting.
 */
export class QualityController {
  private step = 0;
  private slow = 0;
  private skip = 1;
  private fpsBeforeStep = 0;
  private done = false;

  constructor(private readonly requested: number, enabled: boolean) {
    this.done = !enabled;
  }

  /** Ignores the next measurement: it includes the work of building the shapes. */
  settle(): void {
    this.skip = 1;
    this.slow = 0;
  }

  /** Receives the fps of each measurement. Returns the new count when it has to change. */
  update(fps: number): number | null {
    if (this.done) return null;
    if (this.skip > 0) {
      this.skip--;
      return null;
    }
    if (fps >= MIN_FPS) {
      this.slow = 0;
      return null;
    }
    if (++this.slow < SLOW_WINDOWS) return null;
    this.slow = 0;

    if (this.step > 0 && fps < this.fpsBeforeStep * MIN_GAIN) {
      this.done = true;
      return this.countAt(this.step - 1);
    }
    const next = this.countAt(this.step + 1);
    if (this.step + 1 >= STEPS.length || next < MIN_COUNT) {
      this.done = true;
      return null;
    }
    this.fpsBeforeStep = fps;
    this.step++;
    return next;
  }

  private countAt(step: number): number {
    return Math.floor(this.requested * STEPS[step]);
  }
}
