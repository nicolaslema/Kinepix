import { describe, expect, it } from "vitest";
import { PixelGridEffect } from "@kinepix/effects";
import { resolvePixelGridConfig } from "../../effects/src/entities/pixel-grid/normalizeConfig";
import { PRESETS, STATES } from "./looks";
import { resolvePixelGridOptions } from "./resolve";
import type { UsePixelGridOptions } from "./types";

const resolve = (options: UsePixelGridOptions, dark?: boolean) => resolvePixelGridOptions(options, dark);

describe("resolvePixelGridOptions", () => {
  it("starts with hover and ripples on, everything else off, and a transparent background", () => {
    const { config, influenceOptions } = resolve({});
    expect(influenceOptions).toEqual({ hover: true, ripple: true, organic: false });
    expect(config.canvasBackground).toBeNull();
    const resolved = resolvePixelGridConfig(config);
    expect(resolved.warnings).toEqual([]);
    expect(resolved.breathing.enabled).toBe(false);
    expect(Object.values(resolved.effects).some(({ enabled }) => enabled)).toBe(false);
  });

  it.each(["breathing", "depth", "magnetic", "waveWobble", "dissolve", "noise"] as const)("%s takes true, false or an object", (name) => {
    const read = (value: unknown) => {
      const { config } = resolve({ [name]: value });
      return { breathing: config.breathing, depth: config.depth, magnetic: config.hoverEffects?.magnetic, noise: config.organicNoise, ...config.effects }[name];
    };
    expect(read(true)).toMatchObject({ enabled: true });
    expect(read(false)).toEqual({ enabled: false });
    expect(read({ speed: 3 })).toMatchObject({ enabled: true, speed: 3 });
    expect(read(undefined)?.enabled).toBeUndefined();
  });

  it("turns a feature of the preset off with false, and keeps its values with true", () => {
    expect(resolve({ preset: "card-soft", breathing: false }).config.breathing?.enabled).toBe(false);
    expect(resolve({ preset: "card-soft", breathing: true }).config.breathing).toEqual(PRESETS["card-soft"].breathing);
    expect(resolve({ preset: "card-soft", hover: { radius: 60 } }).config.hoverEffects).toMatchObject({ radius: 60, displace: 2 });
    expect(resolve({ hover: false, ripple: false }).influenceOptions).toEqual({ hover: false, ripple: false, organic: false });
  });

  it("layers preset, theme, options and state, in that order", () => {
    const layers: UsePixelGridOptions = { preset: "hero-image", theme: { colors: ["red"], background: "blue" } };
    expect(resolve(layers).config).toMatchObject({ gap: 6, colors: ["red"], canvasBackground: "blue" });
    expect(resolve({ ...layers, colors: ["lime"], background: null }).config).toMatchObject({ colors: ["lime"], canvasBackground: null });
    expect(resolve({ ...layers, colors: ["lime"], state: "error" }).config.colors).toEqual(STATES.error.colors);
  });

  it("follows the system theme", () => {
    expect(resolve({ theme: "system" }, true).config).toEqual(resolve({ theme: "dark" }).config);
    expect(resolve({ theme: "system" }, false).config).toEqual(resolve({ theme: "light" }).config);
  });

  it("switches to reactive hover when an option needs it, and reacts everywhere without a mask", () => {
    expect(resolve({ hover: { radius: 80 } }).config.hoverEffects?.mode).toBeUndefined();
    expect(resolve({ hover: { displace: 9 } }).config.hoverEffects).toMatchObject({ mode: "reactive", interactionScope: "all" });
    expect(resolve({ hover: { displace: 9 }, text: "A" }).config.hoverEffects?.interactionScope).toBeUndefined();
    expect(resolve({ hover: { displace: 9, mode: "classic" } }).config.hoverEffects?.mode).toBe("classic");
  });

  it("fits texts and images, unless they have a size", () => {
    expect(resolve({ text: "HOLA" }).config).toMatchObject({ textMask: { text: "HOLA", fit: 0.8 }, initialMask: "text" });
    expect(resolve({ text: { text: "HOLA", fontSize: 40 } }).config.textMask).toEqual({ text: "HOLA", fontSize: 40, fontWeight: 900, strength: 1.6, blurRadius: 1 });
    expect(resolve({ image: "a.png" }).config).toMatchObject({ imageMask: { src: "a.png", fit: 0.8 }, initialMask: "image" });
    expect(resolve({ image: { src: "a.png", scale: 2 } }).config.imageMask).toEqual({ src: "a.png", scale: 2 });
  });

  it("builds a sequence that the library accepts without warnings", () => {
    const { config } = resolve({
      sequence: { loop: false, steps: [{ text: "UNO", holdMs: 500, transition: "fade" }, {}, { image: "a.png" }, { text: "DOS", image: "b.png", blend: "multiply" }] }
    });
    const { maskTimeline, warnings } = resolvePixelGridConfig(config);
    expect(warnings).toEqual([]);
    expect(maskTimeline).toMatchObject({ enabled: true, autoplay: true, loop: false });
    expect(maskTimeline.steps).toHaveLength(3);
    expect(maskTimeline.steps[0]).toMatchObject({ holdMs: 500, transition: { mode: "fade", durationMs: 1200 } });
    expect(maskTimeline.steps[2].maskRefs?.map(({ type, blendMode }) => [type, blendMode])).toEqual([["text", undefined], ["image", "multiply"]]);
  });

  it("shows text and image together without a sequence", () => {
    const { maskTimeline } = resolvePixelGridConfig(resolve({ text: "A", image: "a.png" }).config);
    expect(maskTimeline.steps[0].maskRefs).toHaveLength(2);
    expect(maskTimeline).toMatchObject({ autoplay: false, loop: false });
  });

  it("covers the canvas with noise, and accepts layers", () => {
    expect(resolve({ noise: true }).config.organicNoise).toEqual({ enabled: true, falloff: "none" });
    expect(resolve({ noise: { radius: 90 } }).config.organicNoise).toEqual({ enabled: true, radius: 90 });
    const { organicNoiseLayers, organicNoise } = resolvePixelGridConfig(resolve({ preset: "card-soft", noise: [{ pattern: "cells" }, {}] }).config);
    expect(organicNoise.enabled).toBe(false);
    expect(organicNoiseLayers.map(({ enabled, pattern, falloff }) => [enabled, pattern, falloff])).toEqual([[true, "cells", "none"], [true, "waves", "none"]]);
  });

  it("reduces motion for everyone with always, and for nobody with never", () => {
    const { config, influenceOptions } = resolve({ preset: "card-soft", magnetic: true, reducedMotion: "always" });
    expect(influenceOptions.ripple).toBe(false);
    expect([config.breathing?.enabled, config.hoverEffects?.magnetic?.enabled, config.hoverEffects?.jitter]).toEqual([false, false, 0]);
    expect(resolve({ depth: { tilt: 20, relief: 50 }, reducedMotion: "always" }).config.depth).toEqual({ enabled: true, tilt: 0, sway: 0, relief: 50 });
    expect(resolve({ reducedMotion: "never" }).config.respectReducedMotion).toBe(false);
  });

  it.each(Object.keys(PRESETS))("preset %s and every state produce no warnings and do not share objects", (preset) => {
    for (const state of Object.keys(STATES)) {
      const { config } = resolve({ preset: preset as never, state: state as never });
      expect(resolvePixelGridConfig(config).warnings).toEqual([]);
      if (config.breathing) config.breathing.speed = 99;
    }
    expect(PRESETS["card-soft"].breathing?.speed).toBe(1.1);
  });

  it.each(["card-soft", "card-ripple"] as const)("preset %s shows something with nothing else set", (preset) => {
    const { config, influenceOptions } = resolve({ preset });
    const effect = new PixelGridEffect({ mouse: { x: -999, y: -999, inside: false, down: false } }, 200, 100, config, influenceOptions);
    for (let i = 0; i < 60; i++) effect.update(16);
    expect(effect.getDebugSnapshot().activeCells).toBeGreaterThan(100);
  });
});
