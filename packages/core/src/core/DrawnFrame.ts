import type { Entity } from "../scene/Entity";

const HIDDEN = -1;

/** Remembers what the last frame showed, to know if the next one would look the same. */
export class DrawnFrame {
  private entities: readonly Entity[] | null = null;
  private versions: Array<number | null> = [];
  private settings: readonly unknown[] = [];

  /** Remembers this frame. Returns true if it may look different from the previous one. */
  update(entities: readonly Entity[], settings: readonly unknown[]): boolean {
    let changed = entities !== this.entities || settings.some((value, i) => value !== this.settings[i]);
    this.entities = entities; // the scene replaces the list when it changes
    this.settings = settings;
    this.versions.length = entities.length;
    for (let i = 0; i < entities.length; i++) {
      const version = entities[i].active ? entities[i].getRenderVersion() : HIDDEN;
      if (version === null || version !== this.versions[i]) changed = true;
      this.versions[i] = version;
    }
    return changed;
  }

  forget(): void {
    this.entities = null;
  }
}
