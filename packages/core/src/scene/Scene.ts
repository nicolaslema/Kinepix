import { Entity } from "./Entity";
import { IRenderer } from "../renderers/IRenderer";

export interface RemoveEntityOptions {
  /** Do not destroy the entity, because it will be added again. Default `false`. */
  keep?: boolean;
}

export class Scene {
  /** Replaced instead of modified, so that entities can be added and removed during a frame. */
  private entities: Entity[] = [];

  add(entity: Entity): void {
    if (this.entities.includes(entity)) return;
    this.entities = [...this.entities, entity].sort((a, b) => a.zIndex - b.zIndex);
    entity.onAdd();
  }

  remove(entity: Entity, { keep = false }: RemoveEntityOptions = {}): void {
    if (!this.entities.includes(entity)) return;
    this.entities = this.entities.filter((other) => other !== entity);
    if (keep) entity.onRemove();
    else destroyEntity(entity);
  }

  update(deltaTime: number): void {
    const { entities } = this;
    for (const entity of entities) {
      if (entity.active && this.isPresent(entity, entities)) {
        entity.update(deltaTime);
      }
    }
  }

  render(renderer: IRenderer, alpha = 1): void {
    const { entities } = this;
    for (const entity of entities) {
      if (entity.active && this.isPresent(entity, entities)) {
        entity.render(renderer, alpha);
      }
    }
  }

  /** False when it was removed after `entities` was read. */
  private isPresent(entity: Entity, entities: readonly Entity[]): boolean {
    return entities === this.entities || this.entities.includes(entity);
  }

  getEntities(): readonly Entity[] {
    return this.entities;
  }

  /** Destroys every entity, even if some fail. Then throws the first error. */
  destroy(): void {
    const { entities } = this;
    this.entities = [];
    const errors: unknown[] = [];
    for (const entity of entities) {
      try {
        destroyEntity(entity);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0) throw errors[0];
  }
}

function destroyEntity(entity: Entity): void {
  try {
    entity.onRemove();
  } finally {
    entity.onDestroy();
  }
}
