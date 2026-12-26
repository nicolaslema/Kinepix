import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Engine } from "./Engine";
import { Entity } from "../scene/Entity";
import type { IRenderer } from "../renderers/IRenderer";

class Picture extends Entity {
  version: number | null = 1;
  render = vi.fn();
  override getRenderVersion(): number | null {
    return this.version;
  }
}

describe("Engine at rest", () => {
  let frame: FrameRequestCallback;
  let now: number;
  let canvas: HTMLCanvasElement;
  let renderer: IRenderer;
  let engine: Engine;
  let picture: Picture;

  /** How many of the next frames are drawn. */
  const drawn = (frames = 3): number => {
    vi.mocked(renderer.clear).mockClear();
    for (let i = 0; i < frames; i++) frame((now += 16));
    return vi.mocked(renderer.clear).mock.calls.length;
  };

  beforeEach(() => {
    now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { frame = callback; return 1; });
    vi.stubGlobal("cancelAnimationFrame", () => {});
    canvas = document.createElement("canvas");
    renderer = {
      clear: vi.fn(), resize: vi.fn(),
      getContext: () => ({ save() {}, restore() {}, transform() {} }) as unknown as CanvasRenderingContext2D
    };
    engine = new Engine({ canvas, width: 100, height: 100, rendererFactory: () => renderer });
    picture = new Picture();
    engine.addEntity(picture);
    engine.start();
  });
  afterEach(() => {
    engine.destroy();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("draws once while nothing changes, and keeps updating", () => {
    const update = vi.spyOn(picture, "update");
    expect(drawn(10)).toBe(1);
    expect(picture.render).toHaveBeenCalledTimes(1);
    expect(update.mock.calls.length).toBeGreaterThan(5);
  });

  it.each<[string, () => void]>([
    ["an entity changes", () => { picture.version = 2; }],
    ["an entity is hidden", () => { picture.active = false; }],
    ["an entity is added", () => engine.addEntity(new Picture())],
    ["an entity is removed", () => engine.removeEntity(picture)],
    ["the camera moves", () => { engine.getCamera().x = 5; }],
    ["the camera zooms", () => { engine.getCamera().zoom = 2; }],
    ["the background changes", () => engine.setClearColor(null)],
    ["the size changes", () => engine.resize(200, 100)],
    ["the browser gives the canvas back empty", () => void canvas.dispatchEvent(new Event("contextrestored"))]
  ])("draws once more when %s", (_name, change) => {
    drawn();
    change();
    expect(drawn(5)).toBe(1);
  });

  it("draws every frame with an entity that does not tell, or that is moving", () => {
    picture.version = null;
    expect(drawn(4)).toBe(4);
    picture.version = 3;
    expect(drawn(4)).toBe(1);
    engine.addEntity(new (class extends Entity {})());
    expect(drawn(4)).toBe(4);
  });

  it("draws every frame while there are drawing tasks", () => {
    engine.getScheduler().add("overlay", () => {}, { phase: "postRender" });
    expect(drawn(4)).toBe(4);
    engine.getScheduler().remove("overlay");
    drawn();
    expect(drawn(4)).toBe(0);
  });

  it("always draws with redraw", () => {
    drawn();
    engine.redraw();
    engine.redraw();
    expect(picture.render).toHaveBeenCalledTimes(3);
  });

  it("restores the scale of a canvas that the browser gives back", () => {
    drawn();
    vi.mocked(renderer.resize).mockClear();
    canvas.dispatchEvent(new Event("contextrestored"));
    drawn();
    expect(renderer.resize).toHaveBeenCalledTimes(1);
  });
});
