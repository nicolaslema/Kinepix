import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PixelGridEffect } from "../../entities/PixelGridEffect";
import { TextMaskInfluence } from "./TextMaskInfluence";

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe("text masks and web fonts", () => {
  let fillText: ReturnType<typeof vi.fn>;
  let textWidth: number;
  let ready: boolean;
  let finish: () => void;
  let fail: () => void;
  let load: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fillText = vi.fn();
    textWidth = 40;
    ready = false;
    load = vi.fn(() => new Promise<unknown[]>((resolve, reject) => {
      finish = () => resolve([{}]);
      fail = () => reject(new Error("network"));
    }));
    Object.defineProperty(document, "fonts", { configurable: true, value: { load, check: () => ready } });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillText,
      measureText: () => ({ width: textWidth, actualBoundingBoxAscent: 20, actualBoundingBoxDescent: 5 }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => {
    delete (document as { fonts?: unknown }).fonts;
    vi.restoreAllMocks();
  });

  it("regenerates the mask once the font has loaded", async () => {
    const onRegenerate = vi.fn();
    const mask = new TextMaskInfluence("HI", 0, 0, { font: "700 40px Web", onRegenerate });
    expect(load).toHaveBeenCalledWith("700 40px Web", "HI");
    expect(mask.getWidth()).toBe(40);

    textWidth = 70;
    finish();
    await flush();
    expect(mask.getWidth()).toBe(70);
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("does nothing after dispose()", async () => {
    const mask = new TextMaskInfluence("HI", 0, 0, { font: "700 40px Web" });
    fillText.mockClear();
    mask.dispose();
    finish();
    await flush();
    expect(fillText).not.toHaveBeenCalled();
  });

  it("does not wait for fonts that are already available", () => {
    ready = true;
    new TextMaskInfluence("HI", 0, 0, { font: "700 40px Arial" });
    expect(load).not.toHaveBeenCalled();
  });

  it("keeps the fallback mask if the font fails to load", async () => {
    const mask = new TextMaskInfluence("HI", 0, 0, { font: "700 40px Web" });
    fail();
    await flush();
    expect(mask.getWidth()).toBe(40);
  });

  it("is cancelled when the effect is destroyed", async () => {
    const effect = new PixelGridEffect(
      { mouse: { x: 0, y: 0, inside: false, down: false } },
      100,
      100,
      { colors: ["#fff"], gap: 10, expandEase: 0.1, breathSpeed: 1, textMask: { text: "HI", font: "700 40px Web" } }
    );
    expect(load).toHaveBeenCalledTimes(1);
    fillText.mockClear();
    effect.onDestroy();
    finish();
    await flush();
    expect(fillText).not.toHaveBeenCalled();
  });
});
