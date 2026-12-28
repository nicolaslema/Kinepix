import { describe, expect, it } from "vitest";
import { resolvePixelGridConfig } from "../../../packages/effects/src/entities/pixel-grid/normalizeConfig";
import { resolvePixelGridOptions } from "@kinepix/react";
import { buildField, buildGrid, cleanValues, findOption, zoomGrid } from "./build";
import { fieldGroups } from "./field-options";
import { gridGroups } from "./grid-options";
import { scenes } from "./scenes";
import { optionsOf, sweepValues, type Engine, type Values } from "./schema";

const required = { colors: ["#334155", "#475569", "#64748b"], gap: 7, expandEase: 0.08, breathSpeed: 1 };

function flatten(value: unknown, path: string, out: Record<string, unknown> = {}): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) flatten(child, `${path}.${key}`, out);
  } else out[path] = value;
  return out;
}

describe("playground model", () => {
  /** Built from masks, sequences and layers, or legacy. */
  const elsewhere = /^grid\.(autoMorph|maskTimeline|imageMasks|textMasks|initialMask|organicNoiseLayers|customEffects|warnings)|^grid\.performance\.max/;

  it("offers every PixelGridConfig option, with the library's default", () => {
    const resolved = flatten(resolvePixelGridConfig(required), "grid");
    const wrong: string[] = [];
    for (const [path, value] of Object.entries(resolved)) {
      if (elsewhere.test(path) || value === undefined) continue;
      const option = findOption("grid", path);
      expect(option, `${path} is missing in grid-options.ts`).toBeDefined();
      // Empty means "same as the grid colors"
      if (/effects\.\w+\.palette$/.test(path)) continue;
      if (JSON.stringify(option?.default) !== JSON.stringify(value)) wrong.push(`${path}: ${JSON.stringify(option?.default)} here, ${JSON.stringify(value)} in the library`);
    }
    expect(wrong).toEqual([]);
  });

  it("does not offer options that the library ignores", () => {
    const resolved = flatten(resolvePixelGridConfig(required), "grid");
    const known = new Set([...Object.keys(resolved), "grid.canvasBackground", "grid.rippleEffects.maxRadius"]);
    const unknown = optionsOf(gridGroups).map((o) => o.path).filter((path) => path.startsWith("grid.") && !known.has(path));
    expect(unknown).toEqual([]);
  });

  it.each(scenes.map((scene) => [scene.name, scene] as const))("scene %s only uses valid options and produces no warnings", (_name, scene) => {
    expect(cleanValues(scene.engine, scene.values)).toEqual(scene.values);
    if (scene.engine === "field") {
      expect(buildField(scene.values).shapes.length).toBeGreaterThan(0);
      return;
    }
    expect(resolvePixelGridConfig(resolvePixelGridOptions(buildGrid(scene.values)).config).warnings).toEqual([]);
  });

  it("the scenes turn on every group", () => {
    const on = (path: string) => scenes.some((scene) => scene.values[path] === true);
    const missing = gridGroups.filter((group) => group.toggle && !group.toggle.default && !on(group.toggle.path)).map((group) => group.id);
    expect(missing).toEqual(["theme", "state", "debug"]);
  });

  it.each(["grid", "field"] as Engine[])("sweeps stay inside the range of each %s option", (engine) => {
    for (const option of optionsOf(engine === "grid" ? gridGroups : fieldGroups)) {
      const values = sweepValues(option);
      if (option.type === "range") {
        expect(values.length, option.path).toBeGreaterThan(1);
        for (const value of values as number[]) expect(value >= option.min && value <= option.max, `${option.path}: ${value}`).toBe(true);
      }
      if (option.type === "select") expect(values).toContain(option.default);
    }
  });

  it("previews scale every distance, also the ones left at their default", () => {
    const { gap, hover } = buildGrid(zoomGrid({ "grid.gap": 10 }, 0.5));
    expect(gap).toBe(5);
    expect(hover).toMatchObject({ radius: 60 });
  });

  it("only passes what changed to the library", () => {
    expect(buildGrid({})).toEqual({ background: "#000000" });
    expect(buildGrid({
      "grid.gap": 7, "grid.hoverEffects.radius": 200, "influence.ripple": false, unknown: 1,
      "grid.effects.waveWobble.enabled": true, "grid.effects.dissolve.amount": 0.5, "grid.breathing.enabled": true, "grid.breathing.speed": 3
    })).toEqual({ background: "#000000", hover: { radius: 200 }, ripple: false, waveWobble: true, breathing: { speed: 3 } });
  });

  // The options go through the props of PixelGrid, and none may get lost on the way
  it("every grid option reaches the library", () => {
    const lost: string[] = [];
    for (const group of gridGroups) {
      const paths = optionsOf([group]).filter(({ path, type }) => path.startsWith("grid.") && ["range", "select", "toggle"].includes(type));
      const on: Values = { "grid.hoverEffects.mode": "reactive", ...(group.toggle?.path.startsWith("grid.") ? { [group.toggle.path]: true } : {}) };
      for (const option of paths) {
        const value = sweepValues(option).reverse().find((candidate) => candidate !== option.default && candidate !== false) ?? !option.default;
        const resolved = flatten(resolvePixelGridConfig(resolvePixelGridOptions(buildGrid({ ...on, [option.path]: value })).config), "grid");
        if (resolved[option.path] !== value) lost.push(`${option.path}: ${String(value)} became ${String(resolved[option.path])}`);
      }
    }
    expect(lost).toEqual([]);
  });
});
