import type { PixelGridConfig } from "@kinepix/effects";
import type { PixelGridPreset, PixelGridState, PixelGridTheme } from "./types";

export const BASE: PixelGridConfig = {
  colors: ["#334155", "#475569", "#64748b"],
  gap: 7,
  expandEase: 0.08,
  breathSpeed: 1
};

/** Each preset looks finished on its own, with nothing else set. */
export const PRESETS: Record<PixelGridPreset, Partial<PixelGridConfig>> = {
  minimal: {},
  "card-soft": {
    hoverEffects: { mode: "reactive", radius: 110, strength: 0.75, displace: 2, jitter: 0.8, deactivate: 0.5 },
    breathing: { enabled: true, speed: 1.1, strength: 0.5, minOpacity: 0.6, maxOpacity: 1 },
    organicNoise: { enabled: true, falloff: "none", strength: 0.3, speed: 0.001 }
  },
  "card-ripple": {
    hoverEffects: { mode: "reactive", radius: 115, displace: 3.5, jitter: 1.1, deactivate: 0.5 },
    rippleEffects: { speed: 0.5, thickness: 52, strength: 28, maxRipples: 28, displaceMultiplier: 2 },
    organicNoise: { enabled: true, falloff: "none", pattern: "perlin", strength: 0.2, speed: 0.0008 }
  },
  "hero-image": {
    gap: 6,
    hoverEffects: { mode: "reactive", radius: 140, displace: 4.5, jitter: 1.35 },
    rippleEffects: { speed: 0.45, thickness: 56, strength: 32, maxRipples: 36, displaceMultiplier: 1.2, jitterMultiplier: 1.2 },
    breathing: { enabled: true, speed: 1.4, strength: 0.75 }
  }
};

export const THEMES: Record<"light" | "dark", PixelGridTheme> = {
  light: {
    colors: ["#cbd5e1", "#94a3b8", "#64748b"],
    background: "#f8fafc",
    hoverTint: ["#64748b", "#475569", "#334155"],
    rippleTint: ["#0f172a", "#334155", "#475569"]
  },
  dark: {
    colors: ["#334155", "#475569", "#64748b"],
    background: "#0b1220",
    hoverTint: ["#94a3b8", "#cbd5e1", "#f8fafc"],
    rippleTint: ["#f8fafc", "#cbd5e1", "#94a3b8"]
  }
};

const cycle = (palette: string[], speed: number, scope: "all" | "activeOnly") => ({
  paletteCycle: { enabled: true, speed, scope, palette }
});

export const STATES: Record<PixelGridState, Partial<PixelGridConfig>> = {
  idle: {},
  hover: { hoverEffects: { mode: "reactive", strength: 1.1, displace: 3, jitter: 1 } },
  active: {
    rippleEffects: { strength: 34, maxRipples: 48 },
    effects: { shockwaveBurst: { enabled: true, triggerMode: "both", strength: 0.55 } }
  },
  success: {
    colors: ["#14532d", "#16a34a", "#22c55e"],
    effects: cycle(["#166534", "#22c55e", "#86efac"], 0.55, "activeOnly")
  },
  error: {
    colors: ["#7f1d1d", "#b91c1c", "#ef4444"],
    effects: cycle(["#991b1b", "#ef4444", "#fca5a5"], 0.6, "activeOnly")
  },
  loading: {
    effects: cycle(["#1e3a8a", "#2563eb", "#60a5fa"], 0.9, "all"),
    breathing: { enabled: true, speed: 1.4 }
  }
};
