import { afterEach, describe, expect, it, vi } from "vitest";
import { PixelGridEffect } from "../PixelGridEffect";
import { resolvePixelGridConfig } from "./normalizeConfig";
import { PixelGridConfig } from "./types";

const base: PixelGridConfig = { colors: ["#111111", "#222222"], gap: 10, expandEase: 0.2, breathSpeed: 1 };
const engine = () => ({ mouse: { x: 50, y: 50, inside: true, down: false } });

describe("invalid options", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses the default for numbers that are not finite, and names the option", () => {
    const resolved = resolvePixelGridConfig({
      ...base,
      hoverEffects: { radius: NaN, magnetic: { strength: Infinity } },
      organicNoises: [{ speed: NaN }]
    });
    expect(resolved.hoverEffects.radius).toBe(120);
    expect(resolved.organicNoiseLayers[0].speed).toBe(0.002);
    expect(resolved.warnings).toEqual([
      "hoverEffects.radius must be a finite number, got NaN. Using the default.",
      "hoverEffects.magnetic.strength must be a finite number, got Infinity. Using the default.",
      "organicNoises[0].speed must be a finite number, got NaN. Using the default."
    ]);
  });

  it("lists the accepted values of an option with a closed list", () => {
    const resolved = resolvePixelGridConfig({ ...base, hoverEffects: { mode: "reactiv" as "reactive" } });
    expect(resolved.hoverEffects.mode).toBe("classic");
    expect(resolved.warnings).toEqual([
      'hoverEffects.mode "reactiv" is not recognized. Use "classic", "reactive". Falling back to "classic".'
    ]);
  });

  it("ignores colors a canvas cannot draw", () => {
    vi.stubGlobal("CSS", { supports: (_: string, color: string) => color !== "#zzz" });
    const resolved = resolvePixelGridConfig({
      ...base,
      colors: ["#zzz", "var(--brand)", "", " red "],
      effects: { paletteCycle: { palette: ["#zzz"] } }
    });
    expect(resolved.colors).toEqual(["red"]);
    expect(resolved.effects.paletteCycle.palette).toEqual(["red"]);
    expect(resolved.warnings).toEqual([
      'colors[0] "#zzz" is not a CSS color. It is ignored.',
      'colors[1] "var(--brand)" uses a CSS variable, which a canvas cannot read. It is ignored.',
      "colors[2] is empty or not a text. It is ignored.",
      'effects.paletteCycle.palette[0] "#zzz" is not a CSS color. It is ignored.',
      "effects.paletteCycle.palette: no valid colors found, using grid colors."
    ]);
  });

  it.each<[string, Partial<PixelGridConfig>]>([
    ["hover", { hoverEffects: { radius: 0 } }],
    ["reactive hover", { hoverEffects: { mode: "reactive", radius: 0, interactionScope: "all", magnetic: { enabled: true, radius: 0 } } }],
    ["ripple", { rippleEffects: { thickness: 0 } }],
    ["noise", { organicNoise: { enabled: true, radius: 0 } }],
    ["breathing", { breathing: { enabled: true, radius: 0, radiusY: 0 } }],
    ["trail", { effects: { magneticTrail: { enabled: true, radius: 0, lifetimeMs: 0, scope: "all" } } }]
  ])("never produces NaN with a size of 0: %s", (_name, config) => {
    const effect = new PixelGridEffect(engine(), 100, 100, { ...base, ...config });
    effect.triggerRipple(50, 50);
    for (let i = 0; i < 10; i++) effect.update(10);
    const buffer = (effect as unknown as { runtime: { getCellBufferForDebug(): Record<string, Float32Array> } }).runtime.getCellBufferForDebug();
    for (const field of ["size", "offsetX", "offsetY", "opacity"]) {
      expect(buffer[field].every(Number.isFinite), field).toBe(true);
    }
  });

  it("explains a missing engine or config, and a size that is not a number", () => {
    const create = (e: unknown, w: number, config: unknown) => () =>
      new PixelGridEffect(e as ReturnType<typeof engine>, w, 100, config as PixelGridConfig);
    expect(create(undefined, 100, base)).toThrow("PixelGridEffect needs an engine");
    expect(create(engine(), 100, undefined)).toThrow("PixelGridEffect needs a config object");
    expect(create(engine(), NaN, base)).toThrow("PixelGridEffect width must be a number of pixels, got NaN.");
    expect(() => create(engine(), 100, base)().resize(100, Infinity)).toThrow("PixelGridEffect height must be a number of pixels, got Infinity.");
  });
});
