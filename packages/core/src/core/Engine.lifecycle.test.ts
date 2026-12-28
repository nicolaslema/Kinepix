import { describe, expect, it, vi } from "vitest";
import { Engine } from "./Engine";
import { IRenderer } from "../renderers/IRenderer";
import { Entity } from "../scene/Entity";

function makeMockRenderer(): IRenderer {
  return {
    clear: vi.fn(),
    resize: vi.fn(),
    destroy: vi.fn(),
    getContext: () =>
      ({
        save: () => {},
        restore: () => {},
        setTransform: () => {},
        transform: () => {}
      } as unknown as CanvasRenderingContext2D)
  };
}

class LifecycleEntity extends Entity {
  onAdd = vi.fn();
  onRemove = vi.fn();
  onDestroy = vi.fn();
}

describe("Engine entity lifecycle", () => {
  it("invokes entity lifecycle hooks on add/remove and engine destroy", () => {
    const canvas = document.createElement("canvas");
    const renderer = makeMockRenderer();
    const engine = new Engine({
      canvas,
      width: 200,
      height: 120,
      rendererFactory: () => renderer
    });

    const entity = new LifecycleEntity();
    engine.addEntity(entity);
    expect(entity.onAdd).toHaveBeenCalledTimes(1);

    engine.removeEntity(entity, { keep: true });
    expect(entity.onRemove).toHaveBeenCalledTimes(1);
    expect(entity.onDestroy).toHaveBeenCalledTimes(0);

    engine.addEntity(entity);
    engine.destroy();

    expect(entity.onRemove).toHaveBeenCalledTimes(2);
    expect(entity.onDestroy).toHaveBeenCalledTimes(1);
  });

  it("destroys an entity when it is removed", () => {
    const engine = new Engine({
      canvas: document.createElement("canvas"), width: 200, height: 120, rendererFactory: makeMockRenderer
    });
    const entity = new LifecycleEntity();
    engine.addEntity(entity);
    engine.removeEntity(entity);
    engine.destroy();
    expect(entity.onRemove).toHaveBeenCalledTimes(1);
    expect(entity.onDestroy).toHaveBeenCalledTimes(1);
  });

  it("frees the input and the renderer even if an entity fails to be destroyed", () => {
    const renderer = makeMockRenderer();
    const engine = new Engine({
      canvas: document.createElement("canvas"), width: 200, height: 120, rendererFactory: () => renderer
    });
    const freeInput = vi.spyOn(engine.getInput(), "destroy");
    const broken = new LifecycleEntity();
    broken.onDestroy.mockImplementation(() => { throw new Error("broken"); });
    engine.addEntity(broken);
    expect(() => engine.destroy()).toThrow("broken");
    expect(freeInput).toHaveBeenCalledTimes(1);
    expect(renderer.destroy).toHaveBeenCalledTimes(1);
  });

  it("resets the canvas before drawing again after a drawing error", () => {
    const renderer = makeMockRenderer();
    const engine = new Engine({
      canvas: document.createElement("canvas"), width: 200, height: 120, devicePixelRatio: 2, rendererFactory: () => renderer
    });
    const entity = new LifecycleEntity();
    const draw = vi.spyOn(entity, "render").mockImplementationOnce(() => { throw new Error("broken"); });
    engine.addEntity(entity);
    vi.mocked(renderer.resize).mockClear();
    expect(() => engine.redraw()).toThrow("broken");
    expect(renderer.resize).not.toHaveBeenCalled();

    engine.redraw();
    engine.redraw();
    expect(renderer.resize).toHaveBeenCalledTimes(1);
    expect(renderer.resize).toHaveBeenCalledWith(200, 120, 2);
    expect(draw).toHaveBeenCalledTimes(3);
  });
});
