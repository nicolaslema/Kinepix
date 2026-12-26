import { palette, range, select, toggle, type Group, type Option } from "./schema";

const SCOPES = [["activeOnly", "Lit cells"], ["all", "All"]] as const;
const TRIGGERS = [["pointerDown", "On press"], ["hoverEnter", "On enter"], ["both", "Both"]] as const;
const POSITIONS = [["top-left", "Top left"], ["top-right", "Top right"], ["bottom-left", "Bottom left"], ["bottom-right", "Bottom right"]] as const;

const threshold = (path: string): Option =>
  range(`${path}.activationThreshold`, "Activation threshold", 0.025, 0, 2, 0.025, { hint: "Size from which a cell counts as lit." });

/** A post-effect: they all start disabled, and most share scope and threshold. */
function effect(name: string, title: string, hint: string, options: Option[], shared: "scoped" | "threshold" | "none" = "scoped"): Group {
  const path = `grid.effects.${name}`;
  return {
    id: name,
    title,
    hint,
    tab: "Effects",
    toggle: toggle(`${path}.enabled`, title, false),
    options: [
      ...options.map((option) => ({ ...option, path: `${path}.${option.path}` })),
      ...(shared === "scoped" ? [select(`${path}.scope`, "Scope", "activeOnly", SCOPES)] : []),
      ...(shared === "none" ? [] : [threshold(path)])
    ]
  };
}

const DEFAULT_SEED = 0x9e3779b9;

const noise = (path: string): Option[] => [
  select(`${path}.pattern`, "Pattern", "waves", [["waves", "Waves"], ["perlin", "Perlin"], ["cells", "Cells"], ["turbulence", "Turbulence"]]),
  select(`${path}.falloff`, "Edge", "radial", [["radial", "Fades out"], ["none", "Whole canvas"]]),
  select(`${path}.position`, "Center", "center", [["center", "Fixed"], ["follow-mouse", "Follows the pointer"]]),
  range(`${path}.radius`, "Radius", 150, 20, 900, 10, { unit: "px" }),
  range(`${path}.strength`, "Strength", 0.4, 0, 2, 0.05),
  range(`${path}.speed`, "Speed", 0.002, 0, 0.01, 0.0005),
  range(`${path}.scale`, "Grain", 1, 0.2, 5, 0.1),
  range(`${path}.seed`, "Seed", DEFAULT_SEED, 1, DEFAULT_SEED, 1)
];

const reactive = { when: (get: (path: string) => unknown) => get("grid.hoverEffects.mode") === "reactive" };
const hasMask = (...kinds: string[]) => ({ when: (get: (path: string) => unknown) => kinds.includes(String(get("mask.kind"))) });
const inReact = { when: (get: (path: string) => unknown) => get("stage.api") === "react" };
const inPage = { when: (get: (path: string) => unknown) => get("stage.api") === "react" && get("stage.frame") === "page" };

export const gridGroups: Group[] = [
  {
    id: "grid", title: "Grid", tab: "Base",
    options: [
      palette("grid.colors", "Colors", ["#334155", "#475569", "#64748b"]),
      { type: "color", path: "grid.canvasBackground", label: "Background", default: "#000000" },
      range("grid.gap", "Gap", 7, 3, 40, 1, { unit: "px", hint: "A smaller gap means more cells and more work." }),
      toggle("canvas.legibleText", "Readable text on phones", true, { hint: "On narrow canvases, uses a smaller gap if the text could not be read." }),
      range("grid.expandEase", "Growth speed", 0.08, 0.01, 1, 0.01),
      range("grid.breathSpeed", "Base rhythm", 1, 0.1, 5, 0.1),
      select("react.preset", "Library preset", "minimal", [["minimal", "minimal"], ["card-soft", "card-soft"], ["card-ripple", "card-ripple"], ["hero-image", "hero-image"]])
    ]
  },
  {
    id: "stage", title: "Setting", tab: "Base",
    options: [
      select("stage.frame", "Shown in", "full", [["full", "Full canvas"], ["card", "Card with content"], ["page", "Scrolling page"]]),
      select("stage.api", "Mounted with", "react", [["react", "React"], ["vanilla", "Without React"]], { hint: "Without React it uses createPixelGrid, always on the full canvas." }),
      select("stage.drawer", "Drawing", "auto", [["auto", "Automatic"], ["canvas2d", "Canvas 2D"]], { hint: "Automatic uses WebGL2 with a graphics card and a large grid. It looks the same, only the cost changes." })
    ]
  },
  {
    id: "mask", title: "Mask", tab: "Content",
    options: [
      select("mask.kind", "Type", "none", [["none", "None"], ["text", "Text"], ["image", "Image"], ["sequence", "Sequence"]]),
      toggle("mask.fit", "Fit the canvas", true, { hint: "The text and the image take the largest size that fits.", ...hasMask("text", "image", "sequence") }),
      range("mask.share", "Share it takes", 0.8, 0.2, 1, 0.05, { when: (get) => Boolean(get("mask.fit")) && get("mask.kind") !== "none" }),
      { type: "text", path: "mask.text.text", label: "Text", default: "KINEPIX", ...hasMask("text") },
      select("mask.text.fontFamily", "Font", "Arial", [["Arial", "Arial"], ["Georgia", "Georgia"], ["Impact", "Impact"], ["Courier New", "Courier New"], ["Pixelify Sans", "Pixelify Sans"]], hasMask("text", "sequence")),
      range("mask.text.fontSize", "Size", 160, 40, 480, 10, { unit: "px", when: (get) => !get("mask.fit") && ["text", "sequence"].includes(String(get("mask.kind"))) }),
      select("mask.text.fontWeight", "Weight", "900", [["normal", "Normal"], ["bold", "Bold"], ["900", "Extra bold"]], hasMask("text", "sequence")),
      range("mask.text.strength", "Text strength", 1.6, 0, 3, 0.1, hasMask("text", "sequence")),
      range("mask.text.blurRadius", "Text blur", 1, 0, 20, 1, { unit: "px", ...hasMask("text", "sequence") }),
      select("mask.text.reveal.mode", "Reveal", "instant", [["instant", "At once"], ["typewriter", "Letter by letter"]], hasMask("text", "sequence")),
      range("mask.text.reveal.charsPerSecond", "Letters per second", 12, 1, 40, 1, { when: (get) => get("mask.text.reveal.mode") === "typewriter" && get("mask.kind") !== "none" }),
      toggle("mask.text.reveal.loop", "Repeat the reveal", false, { when: (get) => get("mask.text.reveal.mode") === "typewriter" && get("mask.kind") !== "none" }),
      { type: "image", path: "mask.image.src", label: "Image", default: "sphere", ...hasMask("image") },
      range("mask.image.scale", "Scale", 3, 0.5, 6, 0.1, { when: (get) => !get("mask.fit") && ["image", "sequence"].includes(String(get("mask.kind"))) }),
      select("mask.image.sampleMode", "Reading", "invert", [["invert", "Inverted"], ["luminance", "Luminance"], ["alpha", "Transparency"], ["threshold", "Threshold"]], hasMask("image", "sequence")),
      range("mask.image.threshold", "Threshold", 0.5, 0, 1, 0.05, { when: (get) => get("mask.image.sampleMode") === "threshold" && ["image", "sequence"].includes(String(get("mask.kind"))) }),
      range("mask.image.strength", "Image strength", 1.5, 0, 3, 0.1, hasMask("image", "sequence")),
      range("mask.image.blurRadius", "Image blur", 0, 0, 20, 1, { unit: "px", ...hasMask("image", "sequence") }),
      toggle("mask.image.dithering", "Dithering", false, hasMask("image", "sequence"))
    ]
  },
  {
    id: "sequence", title: "Sequence", tab: "Content", hint: "Used when the mask type is Sequence.",
    options: [
      {
        type: "sequence", path: "mask.sequence.steps", label: "Steps", ...hasMask("sequence"),
        default: [
          { type: "text", text: "HELLO", image: "sphere", blend: "max", holdMs: 1500, mode: "morph", durationMs: 1200 },
          { type: "image", text: "", image: "sphere", blend: "max", holdMs: 1500, mode: "dissolve", durationMs: 1200 }
        ]
      },
      toggle("mask.sequence.autoplay", "Start on its own", true, hasMask("sequence")),
      toggle("mask.sequence.loop", "Repeat", true, hasMask("sequence"))
    ]
  },
  {
    id: "hover", title: "Pointer", tab: "Interaction", toggle: toggle("influence.hover", "Pointer", true),
    options: [
      select("grid.hoverEffects.mode", "Mode", "classic", [["classic", "Classic"], ["reactive", "Reactive"]]),
      range("grid.hoverEffects.radius", "Radius", 120, 10, 500, 5, { unit: "px" }),
      range("grid.hoverEffects.strength", "Strength", 1, 0, 3, 0.05),
      select("grid.hoverEffects.interactionScope", "Scope", "imageMask", [["imageMask", "Inside the mask"], ["activeOnly", "Lit cells"], ["all", "All"]], reactive),
      range("grid.hoverEffects.deactivate", "Dimming", 0.8, 0, 1, 0.05, reactive),
      range("grid.hoverEffects.displace", "Push", 3, 0, 60, 0.5, { unit: "px", ...reactive }),
      range("grid.hoverEffects.jitter", "Jitter", 1.25, 0, 20, 0.25, { unit: "px", ...reactive }),
      palette("grid.hoverEffects.tintPalette", "Tint", [], reactive)
    ]
  },
  {
    id: "magnetic", title: "Magnet", tab: "Interaction", toggle: toggle("grid.hoverEffects.magnetic.enabled", "Magnet", false),
    options: [
      select("grid.hoverEffects.magnetic.mode", "Direction", "attract", [["attract", "Attracts"], ["repel", "Repels"]]),
      range("grid.hoverEffects.magnetic.strength", "Strength", 2.5, 0, 8, 0.1),
      range("grid.hoverEffects.magnetic.radius", "Radius", 120, 10, 500, 5, { unit: "px" })
    ]
  },
  {
    id: "ripple", title: "Ripples on click", tab: "Interaction", toggle: toggle("influence.ripple", "Ripples on click", true),
    options: [
      range("grid.rippleEffects.speed", "Speed", 0.5, 0.05, 2, 0.05),
      range("grid.rippleEffects.thickness", "Thickness", 50, 5, 200, 5, { unit: "px" }),
      range("grid.rippleEffects.strength", "Strength", 30, 0, 100, 1),
      range("grid.rippleEffects.maxRadius", "Largest radius", 0, 0, 1500, 25, { unit: "px", hint: "0 uses the size of the canvas." }),
      range("grid.rippleEffects.maxRipples", "Ripples at once", 20, 1, 60, 1),
      toggle("grid.rippleEffects.enabled", "Moves the cells", true),
      range("grid.rippleEffects.deactivateMultiplier", "Dimming", 1, 0, 4, 0.1),
      range("grid.rippleEffects.displaceMultiplier", "Push", 1, 0, 6, 0.1),
      range("grid.rippleEffects.jitterMultiplier", "Jitter", 1, 0, 6, 0.1),
      palette("grid.rippleEffects.tintPalette", "Tint", []),
      select("react.rippleTrigger", "Triggered", "click", [["click", "On click"], ["press", "On press"], ["none", "Only from code"]])
    ]
  },
  {
    id: "breathing", title: "Breathing", tab: "Ambient", toggle: toggle("grid.breathing.enabled", "Breathing", false),
    options: [
      range("grid.breathing.speed", "Speed", 1, 0.1, 8, 0.1),
      range("grid.breathing.strength", "Strength", 0.9, 0, 2, 0.05),
      range("grid.breathing.radius", "Horizontal radius", 120, 10, 800, 10, { unit: "px" }),
      range("grid.breathing.radiusY", "Vertical radius", 120, 10, 800, 10, { unit: "px" }),
      range("grid.breathing.minOpacity", "Lowest opacity", 0.55, 0, 1, 0.05),
      range("grid.breathing.maxOpacity", "Highest opacity", 1, 0, 1, 0.05),
      toggle("grid.breathing.affectHover", "Affects the pointer", true),
      toggle("grid.breathing.affectImage", "Affects the image", true),
      toggle("grid.breathing.affectText", "Affects the text", true)
    ]
  },
  {
    id: "depth", title: "Depth", tab: "Ambient", hint: "The grid tilts towards the pointer, and big cells stand out.",
    toggle: toggle("grid.depth.enabled", "Depth", false),
    options: [
      range("grid.depth.tilt", "Tilt", 12, 0, 45, 1, { unit: "°" }),
      range("grid.depth.relief", "Relief", 30, 0, 200, 5, { unit: "px" }),
      range("grid.depth.perspective", "Distance", 1.2, 0.6, 4, 0.1, { hint: "The closer, the stronger." }),
      range("grid.depth.shade", "Shade", 0.4, 0, 1, 0.05),
      range("grid.depth.sway", "Sway without pointer", 3, 0, 20, 1, { unit: "°" })
    ]
  },
  { id: "noise", title: "Organic noise", tab: "Ambient", toggle: toggle("grid.organicNoise.enabled", "Organic noise", false), options: noise("grid.organicNoise") },
  { id: "noise2", title: "Second noise layer", tab: "Ambient", toggle: toggle("layer.enabled", "Second noise layer", false), options: noise("layer") },

  effect("paletteCycle", "Palette cycle", "All the cells change color at once.", [
    range("speed", "Speed", 0.45, 0, 4, 0.05), palette("palette", "Palette", [], { hint: "Empty uses the colors of the grid." })]),
  effect("chromaticBreathing", "Chromatic breathing", "Each cell changes color at its own pace.", [
    range("speed", "Speed", 1, 0, 8, 0.1), palette("palette", "Palette", [], { hint: "Empty uses the colors of the grid." })]),
  effect("dissolve", "Dissolve", "Turns off random cells.", [
    range("speed", "Speed", 0.85, 0, 4, 0.05), range("amount", "Amount", 0.35, 0, 1, 0.05)]),
  effect("waveWobble", "Wave wobble", "Moves the cells in waves.", [
    range("amplitude", "Amplitude", 6, 0, 60, 1, { unit: "px" }), range("frequency", "Frequency", 0.02, 0.002, 0.1, 0.002),
    range("speed", "Speed", 1, 0, 6, 0.1),
    select("direction", "Direction", "both", [["both", "Both"], ["horizontal", "Horizontal"], ["vertical", "Vertical"]])]),
  effect("scanLineReveal", "Scan line", "A band crosses the grid and lights what it leaves behind.", [
    select("direction", "Direction", "horizontal", [["horizontal", "Horizontal"], ["vertical", "Vertical"]]),
    range("speed", "Speed", 80, 10, 800, 10), range("bandWidth", "Width", 60, 5, 400, 5, { unit: "px" }), toggle("loop", "Repeat", true)], "none"),
  effect("shockwaveBurst", "Shockwave", "A ring that lights the cells.", [
    select("triggerMode", "Triggered", "pointerDown", TRIGGERS), range("speed", "Speed", 0.85, 0.1, 4, 0.05),
    range("strength", "Strength", 0.4, 0, 2, 0.05), range("thickness", "Thickness", 32, 1, 160, 1, { unit: "px" }), range("maxBursts", "At once", 16, 1, 64, 1)]),
  effect("glitchRgbSplit", "Glitch", "Shakes and mixes colors near the pointer.", [
    select("triggerMode", "Triggered", "pointerDown", TRIGGERS), range("radius", "Radius", 70, 10, 500, 5, { unit: "px" }),
    range("jitterAmount", "Shake", 4, 0, 60, 1, { unit: "px" }), range("durationMs", "Duration", 220, 40, 2000, 20, { unit: "ms" }), range("maxBursts", "At once", 6, 1, 32, 1)]),
  effect("magneticTrail", "Trail", "The path of the pointer keeps attracting cells.", [
    range("radius", "Radius", 90, 10, 400, 5, { unit: "px" }), range("strength", "Strength", 1.2, 0, 20, 0.2), range("lifetimeMs", "Duration", 500, 50, 4000, 50, { unit: "ms" }),
    range("maxPoints", "Points", 24, 1, 64, 1), range("sampleIntervalMs", "Interval", 40, 8, 300, 4, { unit: "ms" })]),
  effect("gravityFallApart", "Fall apart", "Cells fall when they go out.", [
    range("gravity", "Gravity", 0.0009, 0.0001, 0.005, 0.0001), range("fallDurationMs", "Duration", 650, 100, 3000, 50, { unit: "ms" })], "threshold"),
  effect("constellationConnect", "Constellation", "Lit cells with neighbors shine more.", [
    range("radius", "Radius", 140, 10, 500, 5, { unit: "px" }), range("linkDistance", "Link distance", 45, 5, 200, 5, { unit: "px" }),
    range("maxCandidates", "Cells checked", 120, 10, 400, 10), range("strength", "Strength", 1, 0, 2, 0.05)], "threshold"),
  effect("cursorSpotlight", "Spotlight", "Darkens what is far from the pointer.", [
    range("radius", "Radius", 180, 10, 600, 10, { unit: "px" }), range("falloff", "Transition", 140, 10, 600, 10, { unit: "px" }), range("minOpacity", "Far opacity", 0.12, 0, 1, 0.02)], "none"),

  {
    id: "scroll", title: "Ripples on scroll", tab: "Page", hint: "Needs the Scrolling page setting, mounted with React.",
    toggle: toggle("react.scrollRipples.enabled", "Ripples on scroll", false),
    options: [
      range("react.scrollRipples.intensity", "Intensity", 1, 0, 4, 0.1, inPage),
      select("react.scrollRipples.direction", "Direction", "both", [["both", "Both"], ["down", "Going down"], ["up", "Going up"]], inPage),
      select("react.scrollRipples.edge", "Origin", "leading", [["leading", "Leading edge"], ["trailing", "Trailing edge"], ["center", "Center"]], inPage),
      range("react.scrollRipples.cooldownMs", "Pause", 90, 0, 2000, 10, { unit: "ms", ...inPage }),
      range("react.scrollRipples.maxRipples", "Ripples per gesture", 3, 1, 12, 1, inPage)
    ]
  },
  {
    id: "appear", title: "Entrance", tab: "Page", hint: "Needs the Scrolling page setting, mounted with React.",
    toggle: toggle("react.appear.enabled", "Entrance", false),
    options: [
      select("react.appear.style", "Style", "fade", [["fade", "Fade"], ["lift", "Lift"], ["zoom", "Zoom"]], inPage),
      range("react.appear.distance", "Distance", 24, 0, 120, 2, { unit: "px", ...inPage }),
      toggle("react.appear.once", "Only once", false, inPage),
      toggle("react.appear.ripple", "Ripple on entrance", true, inPage),
      toggle("react.appear.play", "Play the sequence on entrance", true, inPage),
      toggle("react.appear.pause", "Pause the sequence on exit", false, inPage)
    ]
  },
  {
    id: "theme", title: "Theme", tab: "Page", hint: "Colors chosen by hand win over it.", toggle: toggle("react.theme.enabled", "Theme", false),
    options: [select("react.theme.value", "Mode", "dark", [["dark", "Dark"], ["light", "Light"], ["system", "System"]])]
  },
  {
    id: "state", title: "Interface state", tab: "Page", hint: "It wins over everything else while it is set.", toggle: toggle("react.state.enabled", "Interface state", false),
    options: [select("react.state.value", "State", "idle", [["idle", "Idle"], ["hover", "Hover"], ["active", "Active"], ["success", "Success"], ["error", "Error"], ["loading", "Loading"]])]
  },
  {
    id: "performance", title: "Quality", tab: "System",
    options: [
      select("canvas.quality", "Loop quality", "medium", [["low", "Low, 45 Hz"], ["medium", "Medium, 60 Hz"], ["high", "High, 75 Hz"]]),
      select("canvas.maxPixelRatio", "Highest density", "2", [["1", "1"], ["2", "2"], ["3", "3"]]),
      select("grid.performance.detail", "Detail", "medium", [["low", "Low"], ["medium", "Medium"], ["high", "High"]]),
      toggle("grid.performance.viewportCulling", "Skip what is off screen", true),
      range("grid.performance.cullingPadding", "Margin", 20, 0, 200, 4, { unit: "px" }),
      range("grid.performance.minRenderableSize", "Smallest size", 0.75, 0.1, 6, 0.05, { unit: "px" }),
      toggle("grid.respectReducedMotion", "Respect reduced motion", true)
    ]
  },
  {
    id: "debug", title: "Debug panel", tab: "System", hint: "Needs React.", toggle: toggle("react.debug.enabled", "Debug panel", false),
    options: [select("react.debug.position", "Position", "top-left", POSITIONS, inReact)]
  }
];
