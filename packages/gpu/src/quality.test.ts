import { describe, expect, it } from "vitest";
import { QualityController } from "./quality";

/** Feeds measurements and records the counts it asks for. */
function run(controller: QualityController, fpsFor: (count: number) => number, start: number, windows = 60): number[] {
  const changes: number[] = [];
  let count = start;
  for (let i = 0; i < windows; i++) {
    const next = controller.update(fpsFor(count));
    if (next === null) continue;
    changes.push((count = next));
    controller.settle();
  }
  return changes;
}

describe("QualityController", () => {
  it("goes down step by step until the frame rate recovers, and stays there", () => {
    expect(run(new QualityController(100_000, true), (n) => 2_000_000 / n, 100_000)).toEqual([60_000, 35_000]);
  });

  it("goes back one step and stops when fewer pixels do not help", () => {
    expect(run(new QualityController(100_000, true), () => 30, 100_000)).toEqual([60_000, 100_000]);
  });

  it("ignores short drops and the measurement after a build", () => {
    const controller = new QualityController(100_000, true);
    const fps = [5, 60, 20, 20, 60, 20, 20, 60];
    expect(fps.map((f) => controller.update(f))).toEqual(fps.map(() => null));
  });

  it("does not go below 10,000 pixels, and can be disabled", () => {
    expect(run(new QualityController(15_000, true), (n) => 100_000 / n, 15_000)).toEqual([]);
    expect(run(new QualityController(100_000, false), () => 1, 100_000)).toEqual([]);
  });
});
