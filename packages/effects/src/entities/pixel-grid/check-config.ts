import { PixelGridConfig } from "./types";

const SCOPES = ["activeOnly", "all"];
const TRIGGERS = ["pointerDown", "hoverEnter", "both"];

/** Options with a closed list of values; the first one is the default. */
const CHOICES: Record<string, string[]> = {
  "hoverEffects.mode": ["classic", "reactive"],
  "hoverEffects.interactionScope": ["imageMask", "activeOnly", "all"],
  "hoverEffects.magnetic.mode": ["attract", "repel"],
  "performance.detail": ["medium", "low", "high"],
  "initialMask": ["image", "text"],
  "effects.paletteCycle.scope": SCOPES,
  "effects.dissolve.scope": SCOPES,
  "effects.shockwaveBurst.scope": SCOPES,
  "effects.shockwaveBurst.triggerMode": TRIGGERS,
  "effects.waveWobble.scope": SCOPES,
  "effects.chromaticBreathing.scope": SCOPES,
  "effects.magneticTrail.scope": SCOPES,
  "effects.glitchRgbSplit.scope": SCOPES,
  "effects.glitchRgbSplit.triggerMode": TRIGGERS
};

/** These have their own checks in normalizeConfig. */
const CHECKED_LATER = new Set(["gap", "expandEase", "breathSpeed", "rippleEffects.maxRadius"]);

/**
 * Drops values that would break the grid (NaN, infinite, or not one of the choices), so that
 * their defaults apply, and explains each one.
 */
export function dropInvalidValues(config: PixelGridConfig, warnings: string[]): PixelGridConfig {
  const { customEffects: _checkedLater, ...options } = config;
  return clean(options, "", warnings) as PixelGridConfig;
}

function clean(value: unknown, path: string, warnings: string[]): unknown {
  if (Array.isArray(value)) {
    return value.map((item, i) => clean(item, `${path}[${i}]`, warnings));
  }
  if (typeof value !== "object" || value === null) return value;

  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    const itemPath = path ? `${path}.${key}` : key;
    const choices = CHOICES[itemPath];
    if (typeof item === "number" && !Number.isFinite(item) && !CHECKED_LATER.has(itemPath)) {
      warnings.push(`${itemPath} must be a finite number, got ${item}. Using the default.`);
    } else if (choices && item !== undefined && !choices.includes(item as string)) {
      warnings.push(`${itemPath} "${String(item)}" is not recognized. Use ${choices.map((choice) => `"${choice}"`).join(", ")}. Falling back to "${choices[0]}".`);
    } else {
      result[key] = clean(item, itemPath, warnings);
    }
  }
  return result;
}

/** Keeps the colors a canvas can draw. Without `CSS.supports` only the text is checked. */
export function keepDrawableColors(colors: readonly unknown[], path: string, warnings: string[]): string[] {
  const drawable: string[] = [];
  colors.forEach((entry, i) => {
    const color = typeof entry === "string" ? entry.trim() : "";
    const problem = color === ""
      ? "is empty or not a text"
      : /\bvar\(/.test(color)
        ? `"${color}" uses a CSS variable, which a canvas cannot read`
        : typeof CSS !== "undefined" && typeof CSS.supports === "function" && !CSS.supports("color", color)
          ? `"${color}" is not a CSS color`
          : null;
    if (problem) warnings.push(`${path}[${i}] ${problem}. It is ignored.`);
    else drawable.push(color);
  });
  return drawable;
}
