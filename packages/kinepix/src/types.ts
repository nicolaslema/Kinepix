import type { QualityLevel } from "@kinepix/core";
import type {
  BlendMode,
  BreathingOptions,
  CustomEffect,
  DepthOptions,
  HoverEffectsOptions,
  HoverMagneticOptions,
  MaskTimelineTransitionMode,
  OrganicNoiseOptions,
  PerformanceOptions,
  PixelGridEffectsOptions,
  PixelGridImageMaskConfig,
  PixelGridTextMaskConfig,
  RippleEffectsOptions
} from "@kinepix/effects";

/** `true` turns a feature on, `false` turns it off, and an object turns it on with those values. */
export type Toggle<Options> = boolean | Options;
/** A point in CSS pixels, from the top left corner of the canvas. */
export type Vec2 = readonly [number, number];

export type PixelGridPreset = "minimal" | "card-soft" | "card-ripple" | "hero-image";
export type PixelGridState = "idle" | "hover" | "active" | "success" | "error" | "loading";

export interface PixelGridTheme {
  colors?: string[];
  background?: string | null;
  /** Colors of the cells close to the pointer. */
  hoverTint?: string[];
  /** Colors of the cells a ripple goes through. */
  rippleTint?: string[];
}

export type HoverOptions = Omit<HoverEffectsOptions, "magnetic">;

export interface RippleOptions extends Omit<RippleEffectsOptions, "enabled"> {
  /** What sends a ripple. `"none"` leaves it to `ripple()`. Default `"click"`. */
  trigger?: "click" | "press" | "none";
  /** Ripples also push and tint the cells, instead of only lighting them. Default `true`. */
  reactive?: boolean;
}

export interface TextOptions extends Omit<PixelGridTextMaskConfig, "id" | "fontWeight" | "strength" | "blurRadius"> {
  /** Default `900`. */
  fontWeight?: string | number;
  /** How big the cells of the text get. Default `1.6`. */
  strength?: number;
  /** Softens the edges, in pixels. Default `1`. */
  blurRadius?: number;
  text: string;
}

export interface ImageOptions extends Omit<PixelGridImageMaskConfig, "id" | "onError" | "gap"> {
  src: string;
}

export interface PixelGridStep {
  text?: string | TextOptions;
  /** With `text` too, both show at the same time. */
  image?: string | ImageOptions;
  /** Time the step stays. Default `2500`. */
  holdMs?: number;
  /** How it turns into the next step. With `"travel"` the pixels fly from one to the other. Default `"morph"`. */
  transition?: MaskTimelineTransitionMode;
  /** Duration of that transition. Default `1200`. */
  durationMs?: number;
  /** How `text` and `image` combine. Default `"max"`: both show. */
  blend?: BlendMode;
}

/** A number, or a function or ref that is read on every frame. */
export type PixelGridProgress = number | (() => number) | { readonly current: number };

export interface SequenceOptions {
  steps: PixelGridStep[];
  /**
   * Moves the sequence instead of the time, in both directions: `0` is the first step, `1` the
   * second one, and `0.5` is halfway between them. For the scroll, see `getScrollProgress`.
   */
  progress?: PixelGridProgress;
  /** Default `true`. */
  autoplay?: boolean;
  /** Default `true`. */
  loop?: boolean;
}

export interface ScrollRipplesOptions {
  /** From 0 to 4. Default `1`. */
  intensity?: number;
  direction?: "up" | "down" | "both";
  /** Side of the canvas they come from. Default `"leading"`, the one the scroll moves towards. */
  edge?: "leading" | "trailing" | "center";
  /** Shortest time between two groups of ripples. Default `90`. */
  cooldownMs?: number;
  /** Ripples per group with the fastest scroll. Default `3`. */
  maxRipples?: number;
}

export interface AppearOptions {
  /** Default `"fade"`. */
  style?: "fade" | "lift" | "zoom";
  /** Pixels it moves with `"lift"`; also how much it grows with `"zoom"`. Default `24`. */
  distance?: number;
  /** Stays visible after the first time. Default `false`. */
  once?: boolean;
  /** Sends a ripple from the center when it enters. Default `true`. */
  ripple?: boolean;
  /** Plays the sequence when it enters. Default `true`. */
  play?: boolean;
  /** Pauses the sequence when it leaves. Default `false`. */
  pause?: boolean;
}

/** `paletteCycle`, `dissolve`, `waveWobble` and the other post-effects. All of them are off by default. */
export type EffectProps = {
  [Name in keyof PixelGridEffectsOptions]?: Toggle<Omit<NonNullable<PixelGridEffectsOptions[Name]>, "enabled">>;
};

export interface PixelGridOptions extends EffectProps {
  /** A complete look to start from. The other options change it. */
  preset?: PixelGridPreset;
  /** Light or dark colors, the ones of the system, or your own. `colors` and `background` win over it. */
  theme?: "light" | "dark" | "system" | PixelGridTheme;
  /** Look for a state of the interface. It wins over everything else while it is set. */
  state?: PixelGridState;

  colors?: string[];
  /** Any CSS color. Transparent by default, so the CSS background shows. */
  background?: string | null;
  /** Distance between cells in pixels. Default `7`. */
  gap?: number;
  /**
   * On canvases narrower than 600 pixels, like the ones of a phone, uses a smaller `gap` if the
   * texts could not be read, down to `4`. Default `true`.
   */
  legibleText?: boolean;
  /** How fast cells grow, per 1/60 s. Default `0.08`. */
  expandEase?: number;
  /** Base pace of the breathing. Default `1`. */
  breathSpeed?: number;

  /** Drawn with the cells. It fits the canvas unless you give a font size. */
  text?: string | TextOptions;
  /** Drawn with the cells. It fits the canvas unless you give a `scale`. With `text` too, both show. */
  image?: string | ImageOptions;
  /** Texts and images that turn into each other. Replaces `text` and `image`. */
  sequence?: PixelGridStep[] | SequenceOptions;

  /** Cells react to the pointer. On by default. */
  hover?: Toggle<HoverOptions>;
  /** Cells move towards the pointer, or away from it. */
  magnetic?: Toggle<Omit<HoverMagneticOptions, "enabled">>;
  /** Ripples when the canvas area is clicked. On by default. */
  ripple?: Toggle<RippleOptions>;
  /** Lit cells change their opacity, each at its own pace. */
  breathing?: Toggle<Omit<BreathingOptions, "enabled">>;
  /** Perspective: the grid tilts towards the pointer and its big cells stand out. */
  depth?: Toggle<Omit<DepthOptions, "enabled">>;
  /** Moving texture. A list adds several layers. */
  noise?: Toggle<Omit<OrganicNoiseOptions, "enabled">> | Array<Omit<OrganicNoiseOptions, "enabled">>;

  /** Effects of your own, made with `defineEffect`. They run after the ones of the library, in this order. */
  effects?: CustomEffect[];

  /** Ripples while the page scrolls. */
  scrollRipples?: Toggle<ScrollRipplesOptions>;
  /** The canvas appears as it enters the screen. */
  appear?: Toggle<AppearOptions>;

  /**
   * Describes the canvas to assistive technology. By default it is the `text`, or the texts of
   * the `sequence`. Use `""` if they are only decoration, or already are in the page.
   */
  label?: string;
  /** Follow the pointer, even with content over the canvas. Default `true`. */
  pointer?: boolean;
  /**
   * `"auto"` follows the system setting and turns off breathing, ripples, magnetic, jitter and tilt;
   * `"always"` turns them off for everyone, and `"never"` for nobody. Default `"auto"`.
   */
  reducedMotion?: "auto" | "always" | "never";
  /** `"auto"` draws with WebGL2 when it pays off, and with Canvas 2D otherwise. Default `"auto"`. */
  drawing?: "auto" | "canvas2d";
  /** Steps per second of the animation: 45, 60 or 75. Changing it restarts the grid. Default `"medium"`. */
  quality?: QualityLevel;
  /** Limit of canvas pixels per CSS pixel. Default `2`. */
  maxPixelRatio?: number;
  performance?: PerformanceOptions;

  /** The sequence arrived at another step. */
  onStep?: (step: number) => void;
  /** After a ripple from the pointer. */
  onRipple?: (point: Vec2) => void;
  /** The grid could not start, or an image or an effect of your own failed. The rest keeps working. */
  onError?: (error: Error) => void;
}
