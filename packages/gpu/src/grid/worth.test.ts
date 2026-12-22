import { describe, expect, it, vi } from "vitest";
import { CopyCost } from "./worth";

const measure = (cost: CopyCost, area: number, milliseconds: number[]): void => {
  for (const value of milliseconds) {
    expect(cost.isWorth(area, () => 0)).toBe(true);
    cost.add(value);
  }
};
const decide = (cost: CopyCost, area: number, drawn: number): boolean => {
  let result = false;
  for (let i = 0; i < 61; i++) result = cost.isWorth(area, () => drawn);
  return result;
};

describe("CopyCost", () => {
  it("always uses WebGL2 when copies are cheap, without counting cells or minding a slow first one", () => {
    const cost = new CopyCost();
    measure(cost, 100, [30, 0.1, 0.2, 0.1, 0.1]);
    const count = vi.fn(() => 0);
    for (let i = 0; i < 200; i++) expect(cost.isWorth(100, count)).toBe(true);
    expect(count).not.toHaveBeenCalled();
  });

  it("follows the number of cells in view when copies are slow", () => {
    const cost = new CopyCost();
    measure(cost, 100, [15, 15, 15, 15, 15]);
    expect(decide(cost, 100, 3000)).toBe(false);
    expect(decide(cost, 100, 57600)).toBe(true);
    expect(decide(cost, 100, 38000)).toBe(true); // close to the limit: stays as it is
    expect(decide(cost, 100, 3000)).toBe(false);
    expect(decide(cost, 100, 38000)).toBe(false);
  });

  it("measures again when the canvas changes size", () => {
    const cost = new CopyCost();
    measure(cost, 100, [15, 15, 15, 15, 15]);
    expect(decide(cost, 100, 3000)).toBe(false);
    measure(cost, 200, [1, 1, 1, 1, 1]);
    expect(decide(cost, 200, 3000)).toBe(true);
  });
});
