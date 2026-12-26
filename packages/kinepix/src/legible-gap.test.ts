import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLegibleGap } from "./legible-gap";
import { resolvePixelGridOptions } from "./resolve";
import type { PixelGridOptions } from "./types";

const gapFor = (options: PixelGridOptions, width = 373, height = 270): number =>
  getLegibleGap(resolvePixelGridOptions(options).config, width, height);

describe("getLegibleGap", () => {
  beforeEach(() => {
    // Every letter is 0.7 times as wide as the font is high
    const context = {
      font: "",
      measureText(text: string) {
        const size = Number(/([\d.]+)px/.exec(context.font)?.[1]);
        return { width: text.length * size * 0.7, actualBoundingBoxAscent: size * 0.7, actualBoundingBoxDescent: 0 };
      }
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
  });
  afterEach(() => vi.restoreAllMocks());

  it("gives ten cells to each letter on a narrow canvas", () => {
    expect(gapFor({ gap: 8, text: "KINEPIX" })).toBe(4); // 298 px for 7 letters
    expect(gapFor({ gap: 8, text: "HELLO" })).toBe(5);
  });

  it("only makes the gap smaller, down to 4", () => {
    expect(gapFor({ gap: 5, text: "HI" })).toBe(5);
    expect(gapFor({ gap: 8, text: "A VERY LONG TEXT" })).toBe(4);
    expect(gapFor({ gap: 3, text: "A VERY LONG TEXT" })).toBe(3);
  });

  it("leaves wide canvases and grids without text as they are", () => {
    expect(gapFor({ gap: 20, text: "KINEPIX" }, 1200, 400)).toBe(20);
    expect(gapFor({ gap: 20, noise: true })).toBe(20);
    expect(gapFor({ gap: 20, text: "  " })).toBe(20);
    expect(gapFor({ gap: 20, text: "KINEPIX" }, 0, 0)).toBe(20);
  });

  it("follows the longest text of a sequence, and texts with a size of their own", () => {
    expect(gapFor({ gap: 8, sequence: [{ text: "HI" }, { image: "x.png" }, { text: "HELLO" }] })).toBe(5);
    expect(gapFor({ gap: 12, text: { text: "HI", fontSize: 100 } })).toBe(7);
  });
});
