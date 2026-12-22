import { afterEach, describe, expect, it, vi } from "vitest";
import { Engine } from "./Engine";
import { EngineOptions } from "./types";
import { IRenderer } from "../renderers/IRenderer";

const rendererFactory = () => ({ clear: vi.fn(), resize: vi.fn(), getContext: vi.fn() }) as unknown as IRenderer;
const options = (extra: Partial<EngineOptions> = {}): EngineOptions => ({
  canvas: document.createElement("canvas"), width: 100, height: 50, rendererFactory, ...extra
});

describe("Engine errors", () => {
  afterEach(() => vi.restoreAllMocks());

  it("explains a missing canvas", () => {
    expect(() => new Engine(options({ canvas: null as unknown as HTMLCanvasElement }))).toThrow("Engine needs a canvas element");
  });

  it.each([["width", NaN], ["height", -1], ["width", "100%"]])("explains an invalid %s: %s", (name, value) => {
    expect(() => new Engine(options({ [name]: value }))).toThrow(`Engine ${name} must be a number of pixels, 0 or more, got ${value}.`);
  });

  it("checks the size on resize too, and accepts 0", () => {
    const engine = new Engine(options());
    expect(() => engine.resize(NaN, 10)).toThrow("Engine width must be");
    expect(engine.getSize()).toEqual({ width: 100, height: 50 });
    expect(() => engine.resize(0, 0)).not.toThrow();
  });

  it("explains why there is no Canvas 2D context", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(() => new Engine(options({ rendererFactory: undefined }))).toThrow("already has a context of another type");
  });
});
