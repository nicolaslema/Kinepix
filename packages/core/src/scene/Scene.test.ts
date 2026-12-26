import { describe, it, expect, vi } from "vitest";
import { Scene } from "./Scene";
import { Entity } from "./Entity";
import { IRenderer } from "../renderers/IRenderer";

class TestEntity extends Entity {
  onAdd = vi.fn();
  onRemove = vi.fn();
  onDestroy = vi.fn();
  update = vi.fn();
  render = vi.fn();
}

describe("Scene", () => {
  it("should update entities", () => {
    const scene = new Scene();
    const entity = new TestEntity();

    scene.add(entity);
    scene.update(16);

    expect(entity.update).toHaveBeenCalled();
  });

  it("should render entities", () => {
    const scene = new Scene();
    const entity = new TestEntity();

    const renderer = {} as IRenderer;

    scene.add(entity);
    scene.render(renderer, 0.5);

    expect(entity.render).toHaveBeenCalledWith(renderer, 0.5);
  });

  it("should remove entities", () => {
    const scene = new Scene();
    const entity = new TestEntity();

    scene.add(entity);
    scene.remove(entity);

    expect(scene.getEntities().length).toBe(0);
    expect(entity.onAdd).toHaveBeenCalledTimes(1);
    expect(entity.onRemove).toHaveBeenCalledTimes(1);
  });

  it("should ignore duplicate add and fire add hook once", () => {
    const scene = new Scene();
    const entity = new TestEntity();

    scene.add(entity);
    scene.add(entity);

    expect(scene.getEntities().length).toBe(1);
    expect(entity.onAdd).toHaveBeenCalledTimes(1);
  });

  it("should destroy all entities with lifecycle hooks", () => {
    const scene = new Scene();
    const a = new TestEntity();
    const b = new TestEntity();

    scene.add(a);
    scene.add(b);
    scene.destroy();

    expect(scene.getEntities().length).toBe(0);
    expect(a.onRemove).toHaveBeenCalledTimes(1);
    expect(a.onDestroy).toHaveBeenCalledTimes(1);
    expect(b.onRemove).toHaveBeenCalledTimes(1);
    expect(b.onDestroy).toHaveBeenCalledTimes(1);
  });

  it("destroys what it removes, unless it is kept", () => {
    const scene = new Scene();
    const [removed, kept] = [new TestEntity(), new TestEntity()];
    scene.add(removed);
    scene.add(kept);
    scene.remove(removed);
    scene.remove(kept, { keep: true });
    expect(removed.onDestroy).toHaveBeenCalledTimes(1);
    expect(kept.onRemove).toHaveBeenCalledTimes(1);
    expect(kept.onDestroy).not.toHaveBeenCalled();
  });

  it("updates every other entity when one is removed during the update", () => {
    const scene = new Scene();
    const [first, second, third] = [new TestEntity(), new TestEntity(), new TestEntity()];
    for (const entity of [first, second, third]) scene.add(entity);
    first.update.mockImplementation(() => scene.remove(first));
    scene.update(16);
    expect(second.update).toHaveBeenCalledTimes(1);
    expect(third.update).toHaveBeenCalledTimes(1);
  });

  it("does not update an entity that another one has just removed", () => {
    const scene = new Scene();
    const [first, second] = [new TestEntity(), new TestEntity()];
    scene.add(first);
    scene.add(second);
    first.update.mockImplementation(() => scene.remove(second));
    scene.update(16);
    expect(second.update).not.toHaveBeenCalled();
  });

  it("destroys the rest when one entity fails, and then reports it", () => {
    const scene = new Scene();
    const [broken, other] = [new TestEntity(), new TestEntity()];
    broken.onRemove.mockImplementation(() => { throw new Error("broken"); });
    scene.add(broken);
    scene.add(other);
    expect(() => scene.destroy()).toThrow("broken");
    expect(broken.onDestroy).toHaveBeenCalledTimes(1);
    expect(other.onDestroy).toHaveBeenCalledTimes(1);
    expect(scene.getEntities()).toHaveLength(0);
  });
});
