import { describe, expect, it, vi } from "vitest";
import { getScrollProgress } from "./index";

const at = (top: number, height: number): Element => ({ getBoundingClientRect: () => ({ top, height }) }) as Element;

describe("getScrollProgress", () => {
  it("goes through an element taller than the window, up to the last step", () => {
    vi.stubGlobal("innerHeight", 500);
    expect([100, 0, -500, -1000, -3000].map((top) => getScrollProgress(at(top, 1500), 2))).toEqual([0, 0, 1, 2, 2]);
    vi.unstubAllGlobals();
  });

  it("goes from entering to leaving with a shorter one, and is 0 without an element", () => {
    vi.stubGlobal("innerHeight", 500);
    expect([500, 200, -100].map((top) => getScrollProgress(at(top, 100)))).toEqual([0, 0.5, 1]);
    expect(getScrollProgress(null)).toBe(0);
    vi.unstubAllGlobals();
  });
});
