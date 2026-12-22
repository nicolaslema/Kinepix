import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ImageMaskInfluence } from "./ImageMaskInfluence";
import { TextMaskInfluence } from "./TextMaskInfluence";

describe("masks with fit", () => {
  let fonts: string[] = [];
  let image: { width: number; height: number; onload?: () => void };

  beforeEach(() => {
    fonts = [];
    image = { width: 0, height: 0 };
    vi.stubGlobal("Image", function Image() { return image; });
    // Text 3 times as wide as its font size, and as tall as it
    const context = {
      font: "",
      fillText() { fonts.push(this.font); },
      clearRect() {},
      drawImage() {},
      measureText() {
        const size = Number(/([\d.]+)px/.exec(this.font)?.[1]);
        return { width: size * 3, actualBoundingBoxAscent: size, actualBoundingBoxDescent: 0 };
      },
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("gives the text the largest size that fits, and follows the grid", () => {
    const mask = new TextMaskInfluence("HI", 0, 0, { font: "bold 160px Arial", fit: 0.5, area: { width: 600, height: 900 } });
    expect([mask.getWidth(), fonts.at(-1)]).toEqual([300, "bold 100.0px Arial"]);
    mask.setArea({ width: 600, height: 100 });
    expect([mask.getHeight(), fonts.at(-1)]).toEqual([50, "bold 50.0px Arial"]);
    const drawn = fonts.length;
    mask.setArea({ width: 600, height: 100 });
    expect(fonts.length).toBe(drawn);
  });

  it("keeps the size of the font without fit, and also with a blank text", () => {
    const mask = new TextMaskInfluence("HI", 0, 0, { font: "bold 20px Arial" });
    mask.setArea({ width: 600, height: 100 });
    expect(fonts).toEqual(["bold 20px Arial"]);
    expect(() => new TextMaskInfluence(" ", 0, 0, { font: "bold 20px Arial", fit: 1, area: { width: 9, height: 9 } })).not.toThrow();
  });

  it("scales images to the grid, before and after they load", () => {
    const mask = new ImageMaskInfluence("a.png", 0, 0, { fit: 0.5, scale: 9, area: { width: 400, height: 400 } });
    mask.setArea({ width: 800, height: 400 });
    Object.assign(image, { width: 100, height: 50 });
    image.onload?.();
    expect([mask.getWidth(), mask.getHeight()]).toEqual([400, 200]);
    mask.setArea({ width: 200, height: 400 });
    expect([mask.getWidth(), mask.getHeight()]).toEqual([100, 50]);
  });
});
