# Kinepix API

The packages without React: `@kinepix/core` (engine, loop, scene, input) and `@kinepix/effects` (`PixelGridEffect`, masks and influences). For React see [`packages/react/README.md`](packages/react/README.md), and for the WebGL2 field [`packages/gpu/README.md`](packages/gpu/README.md).

**To put a grid in a page, use [`createPixelGrid`](packages/kinepix/README.md), from `kinepix`**: it takes care of the size, the pointer and the drawing. This guide is for building with the pieces, for example several entities on one canvas.

## Create a grid

```ts
import { Engine } from "@kinepix/core";
import { PixelGridEffect } from "@kinepix/effects";

const engine = new Engine({ canvas, width: 1000, height: 700 });
const grid = new PixelGridEffect(engine, 1000, 700, {
  colors: ["#334155", "#475569", "#64748b"],
  gap: 6,
  expandEase: 0.08,
  breathSpeed: 1
});
engine.addEntity(grid);
engine.start();
```

Resize without remount:

```ts
grid.resize(1200, 760);
```

Change options without restarting:

```ts
grid.setOptions({ colors: ["#0ea5e9", "#f97316", "#64748b"], gap: 8, expandEase: 0.08, breathSpeed: 1 });
```

- `config` replaces the previous one completely, so pass every option you want to keep. `influenceOptions` is an optional second argument; leave it out to keep the current ones.
- Cell sizes, ripples, noise, active effects and the mask sequence continue where they were. The sequence starts over only if its current step no longer exists, or if `enabled` or `initialStep` change.
- A new palette of the same length replaces each color with the one in the same place. With another length, colors are dealt again.
- An image loads again only if its `src` changes.

Control the mask sequence:

```ts
grid.goToMaskStep(2);                     // with a transition; { animate: false } to go at once
grid.seekMaskTimeline(1.5);               // stops halfway between the second step and the third
grid.getMaskTimelineState();              // { playing, stepIndex }
```

`onMaskStep`, in the last argument of `PixelGridEffect`, tells each new step.

Draw with WebGL2, with the same result:

```ts
import { createGridDrawer } from "@kinepix/gpu";
grid.setDrawer(createGridDrawer()); // null goes back to Canvas 2D
```

A drawer is any object with `draw(context, cells, frame)`, which returns `false` when Canvas 2D must draw that frame, and an optional `dispose()`. See `PixelGridDrawer`.

Invalid options never stop the grid: they fall back to their default with a `console.warn` that names the option. `Engine` and `PixelGridEffect` throw when they cannot work at all: no canvas, no config, or a size that is not a number.

Runtime diagnostics snapshot:

```ts
const debug = grid.getDebugSnapshot();
// { totalCells, activeCells, activeRipples, timeline: { playing, stepIndex } }
```

### Pieces for custom scenes

`@kinepix/effects` also exports the influences (`HoverInfluence`, `RippleInfluence`, `OrganicNoiseInfluence`), the masks (`TextMaskInfluence`, `ImageMaskInfluence`, `MorphMaskInfluence`) and `InfluenceManager`, to build an effect of your own on `@kinepix/core`. `PixelGridEffect` does not need them.

## Options of the grid

The third argument of `PixelGridEffect`, and what `setOptions` takes. In `createPixelGrid`, and as props of `PixelGrid`, they have shorter names: `hoverEffects` is `hover`, `rippleEffects` is `ripple`, `organicNoise` is `noise`, and each one of `effects` is a prop.

Every group is off until its `enabled` is `true`, except `hoverEffects`, `rippleEffects` and `performance`. Hover and ripples are turned off with the fourth argument: `{ hover: false, ripple: false }`.

<!-- options:start -->

| Option | Type | Default | |
|---|---|---|---|
| `colors` | `string[]` |  | Required, non-empty. Base palette cells are drawn from at rest. No default -- an empty/missing array warns and falls back to a neutral gray palette. |
| `gap` | `number` | `7` | Required, must be `> 0`. Spacing between cells in px. Invalid values warn and fall back to `7`. |
| `expandEase` | `number` | `0.08` | Required, must be `> 0`. Easing factor per 1/60 s for a cell's size interpolating toward its target; the speed does not depend on `quality`. Invalid values warn and fall back to `0.08`. |
| `breathSpeed` | `number` | `1` | Required, must be `> 0`. Base speed for the breathing sine wave (see `breathing.speed`, which scales this). Invalid values warn and fall back to `1`. |
| `canvasBackground` | `string` |  | Color behind the grid, or `null` for a transparent canvas. Without it, the engine keeps its `clearColor`. |
| `respectReducedMotion` | `boolean` | `true` | Whether breathing/ripple/magnetic-hover/jitter motion should be disabled when the user's OS/browser signals `prefers-reduced-motion: reduce`. Default true. |
| `maskTimeline` | `MaskTimelineOptions` |  | Sequence of masks that turn into each other. See its own table. |
| `customEffects` | `CustomEffect[]` |  | Effects of your own, made with `defineEffect`. They run after `effects`, in this order. |
| `organicNoises` | `OrganicNoiseOptions[]` |  | Additional, independent organic-noise instances layered on top of the single `organicNoise` slot above. Each entry defaults `enabled: true` (explicit array membership already signals intent, unlike the legacy singular slot which defaults `enabled: false`). The deprecated loose `organicRadius`/`organicStrength`/`organicSpeed` fallback fields apply only to the singular `organicNoise` slot, never to entries here (there is no legacy array form to fall back from). |
| `imageMask` | `PixelGridImageMaskConfig` |  | Singular image mask. Coexists with `imageMasks[]` -- both are registered, plural entries first. |
| `textMask` | `PixelGridTextMaskConfig` |  | Singular text mask. Coexists with `textMasks[]` -- both are registered, plural entries first. |
| `imageMasks` | `PixelGridImageMaskConfig[]` |  | Multiple image masks, registered before the singular `imageMask` (if also present). |
| `textMasks` | `PixelGridTextMaskConfig[]` |  | Multiple text masks, registered before the singular `textMask` (if also present). |
| `initialMask` | `"image" \| "text"` | `"image"` | Which mask type is active first, when more than one mask is declared. |

#### `hoverEffects`

Hover interaction config -- the only switch that turns this on/off is `PixelGridInfluenceOptions.hover` (this type has no `enabled` field of its own).

| Option | Type | Default | |
|---|---|---|---|
| `mode` | `"classic" \| "reactive"` | `"classic"` |  |
| `radius` | `number` | `120` | Single circular radius (no `radiusY`). |
| `strength` | `number` | `1` |  |
| `interactionScope` | `"all" \| "activeOnly" \| "imageMask"` | `"imageMask"` | Only read in `mode: "reactive"`. |
| `deactivate` | `number` | `0.8` | `mode: "reactive"` only: how strongly hovered cells shrink/deactivate. |
| `displace` | `number` | `3` | `mode: "reactive"` only: outward push magnitude, away from the cursor. |
| `jitter` | `number` | `1.25` | `mode: "reactive"` only: random per-cell wobble magnitude. |
| `tintPalette` | `string[]` |  | `mode: "reactive"` only: colors cycled through for hovered cells. Default `[]` (no tint). |

#### `hoverEffects.magnetic`

Independent, additive pull layered on top of `HoverEffectsOptions` -- not mutually exclusive with `mode: "reactive"` (both write into the same per-cell offset). Disabled (`enabled: false`) by default; `strength`/`radius` are fully independent of `hoverEffects.strength`/`hoverEffects.radius`.

| Option | Type | Default | |
|---|---|---|---|
| `mode` | `"attract" \| "repel"` | `"attract"` |  |
| `strength` | `number` | `2.5` | Pull magnitude. Floored at `0`. |
| `radius` | `number` | `120` | Reach, independent of `hoverEffects.radius` -- may be set larger or smaller with no interaction between the two. Clamped to at least `0.1`. Default `hoverEffects.radius` (120 if that's also unset). |

#### `rippleEffects`

Reactive (automatic, on-hover/click) ripple config. `enabled` here only gates the automatic reactive-ripple-on-interaction pass -- it's a narrower scope than `PixelGridInfluenceOptions.ripple`, the master switch that also blocks manual `triggerRipple()` calls. See the `influenceOptions` reference in API.md.

| Option | Type | Default | |
|---|---|---|---|
| `speed` | `number` | `0.5` | Expansion speed. |
| `thickness` | `number` | `50` | Ring thickness in px. |
| `strength` | `number` | `30` | Peak size boost applied to cells inside the ring. |
| `maxRipples` | `number` | `20` | Cap on simultaneous ripples (oldest recycled once exceeded). |
| `enabled` | `boolean` | `true` | Whether the automatic reactive-ripple-on-interaction pass is active. |
| `deactivateMultiplier` | `number` | `1` | Multiplier on how strongly a ripple deactivates/shrinks cells it passes through. |
| `displaceMultiplier` | `number` | `1` | Multiplier on the outward displacement a ripple applies to cells it passes through. |
| `jitterMultiplier` | `number` | `1` | Multiplier on the random jitter a ripple applies to cells it passes through. |
| `tintPalette` | `string[]` |  | Colors cycled through for cells inside an active ripple. Default `[]` (no tint). |
| `maxRadius` | `number` |  | Radius at which a ripple dies. Omit to derive it from canvas size at construction time (`max(width, height) * 1.2`, the historical default) -- set explicitly for a ripple that stays contained regardless of canvas size. |

#### `breathing`

Ambient per-cell opacity oscillation (a sine wave, phase/offset randomized once per cell at grid creation). Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `speed` | `number` | `1` | Oscillation speed. |
| `radius` | `number` | `120` | Horizontal radius of cells affected. Default `hoverEffects.radius`. |
| `radiusY` | `number` | `120` | Vertical radius, independent of `radius`. Default `radius` (or `hoverEffects.radius` if both are unset). |
| `strength` | `number` | `0.9` | Oscillation amplitude. |
| `minOpacity` | `number` | `0.55` | Opacity floor of the oscillation. Swapped with `maxOpacity` (with a warning) if it ends up greater. |
| `maxOpacity` | `number` | `1` | Opacity ceiling of the oscillation. |
| `affectHover` | `boolean` | `true` | Whether breathing also affects cells already active from hover. |
| `affectImage` | `boolean` | `true` | Whether breathing also affects cells active from an image mask. |
| `affectText` | `boolean` | `true` | Whether breathing also affects cells active from a text mask. |

#### `depth`

Seen from the front, with some volume: the grid tilts and its big cells stand out. Off by default.

| Option | Type | Default | |
|---|---|---|---|
| `tilt` | `number` | `12` | Degrees it tilts towards the pointer at the edges, from 0 to 45. |
| `relief` | `number` | `30` | Pixels that a full-size cell rises over an empty one. |
| `perspective` | `number` | `1.2` | Distance to the viewer, in canvas sizes. Smaller is more dramatic. At least 0.6. |
| `sway` | `number` | `3` | Degrees of the slow movement without a pointer. |
| `shade` | `number` | `0.4` | How much the farthest cells fade, from 0 to 1. |

#### `performance`

| Option | Type | Default | |
|---|---|---|---|
| `detail` | `"low" \| "medium" \| "high"` | `"medium"` | Runtime quality tier, selects the defaults for the other 3 fields below. |
| `viewportCulling` | `boolean` | `true` | Whether cells outside the viewport (plus `cullingPadding`) are skipped during render. Default depends on `detail` (`true` for all 3 tiers). |
| `cullingPadding` | `number` | `20` | Extra px margin around the viewport before a cell is culled. Default depends on `detail` (`low`: 12, `medium`: 20, `high`: 28). Floored at `0`. |
| `minRenderableSize` | `number` | `0.75` | Cells rendered smaller than this (px) are skipped entirely. Default depends on `detail` (`low`: 1, `medium`: 0.75, `high`: 0.5). Floored at `0.1`. |

#### `effects.paletteCycle`

Cycles every cell's `color` through `palette` in lockstep, globally synchronized (contrast with `chromaticBreathing`'s per-cell out-of-phase variant). Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `speed` | `number` | `0.45` | Cycle speed. |
| `scope` | `"all" \| "activeOnly"` | `"activeOnly"` |  |
| `activationThreshold` | `number` | `0.025` |  |
| `palette` | `string[]` |  | Colors cycled through. Default: the grid's own `colors`. |

#### `effects.dissolve`

Fades/dissolves cells out (opacity), typically used for a reveal/transition look. Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `speed` | `number` | `0.85` | Dissolve speed. |
| `amount` | `number` | `0.35` | Dissolve intensity, `0-1`. |
| `scope` | `"all" \| "activeOnly"` | `"activeOnly"` |  |
| `activationThreshold` | `number` | `0.025` |  |

#### `effects.shockwaveBurst`

An expanding ring burst spawned on trigger, distinct from the `rippleEffects` ripple system. Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `speed` | `number` | `0.85` | Expansion speed. |
| `strength` | `number` | `0.4` | Peak effect magnitude. Clamped to `[0, 2]`. |
| `thickness` | `number` | `32` | Ring thickness in px. Clamped to `[1, 160]`. |
| `maxBursts` | `number` | `16` | Cap on simultaneous bursts. Clamped to `[1, 64]`. |
| `triggerMode` | `"pointerDown" \| "hoverEnter" \| "both"` | `"pointerDown"` |  |
| `activationThreshold` | `number` | `0.025` |  |
| `scope` | `"all" \| "activeOnly"` | `"activeOnly"` |  |

#### `effects.waveWobble`

Sinusoidal traveling displacement, additive with hover/magnetic/ripple displacement rather than overwriting it. Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `amplitude` | `number` | `6` | Displacement magnitude in px. |
| `frequency` | `number` | `0.02` | Spatial frequency -- higher means tighter waves. |
| `speed` | `number` | `1` | Time scale. |
| `direction` | `"both" \| "horizontal" \| "vertical"` | `"both"` |  |
| `scope` | `"all" \| "activeOnly"` | `"activeOnly"` |  |
| `activationThreshold` | `number` | `0.025` |  |

#### `effects.cursorSpotlight`

Dims every cell's opacity outside `radius` of the pointer -- the inverse of a hover glow. No `scope`/`activationThreshold` (position-gated, not activity-gated). Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `radius` | `number` | `180` | Radius around the pointer left undimmed. |
| `falloff` | `number` | `140` | Distance (px) over which dimming ramps down to `minOpacity`. |
| `minOpacity` | `number` | `0.12` | Opacity floor at the edge of `falloff`. |

#### `effects.chromaticBreathing`

Cycles each cell's `color` through `palette` driven by that cell's own breathing phase/offset -- out of phase per cell, unlike `paletteCycle`'s synchronized sweep. Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `speed` | `number` | `1` | Same units as `breathing.speed`. |
| `palette` | `string[]` |  | Colors cycled through. Default: the grid's own `colors`. |
| `scope` | `"all" \| "activeOnly"` | `"activeOnly"` |  |
| `activationThreshold` | `number` | `0.025` |  |

#### `effects.scanLineReveal`

A size-boosting sweep that travels along `direction`, revealing cells behind it. No `scope`/`activationThreshold` (an `activeOnly` gate would defeat its own purpose of activating previously-inactive cells). Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `direction` | `"horizontal" \| "vertical"` | `"horizontal"` |  |
| `speed` | `number` | `80` | Sweep speed. |
| `bandWidth` | `number` | `60` | Width (px) of the soft leading edge. |
| `loop` | `boolean` | `true` | Whether the sweep wraps back to the start after clearing the grid, vs. sweeping once and stopping. |

#### `effects.magneticTrail`

Samples the pointer position into a capped, decaying trail; each point pulls nearby cells toward it (same falloff math as `hoverEffects.magnetic`). Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `radius` | `number` | `90` | Pull reach per trail point. |
| `strength` | `number` | `1.2` | Pull magnitude per trail point. |
| `lifetimeMs` | `number` | `500` | How long a trail point survives before fully fading. |
| `maxPoints` | `number` | `24` | Cap on trail points retained at once. |
| `sampleIntervalMs` | `number` | `40` | Minimum interval between recorded trail points while the pointer is over the canvas. |
| `scope` | `"all" \| "activeOnly"` | `"activeOnly"` |  |
| `activationThreshold` | `number` | `0.025` |  |

#### `effects.glitchRgbSplit`

On trigger, spawns a short-lived burst near the pointer: cells within `radius` get a random offset jitter and their color swapped with another cell's, reading as glitchy/chaotic by design. Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `radius` | `number` | `70` | Burst reach. |
| `jitterAmount` | `number` | `4` | Max random offset jitter magnitude. |
| `durationMs` | `number` | `220` | Burst lifetime. |
| `maxBursts` | `number` | `6` | Cap on simultaneous bursts. |
| `triggerMode` | `"pointerDown" \| "hoverEnter" \| "both"` | `"pointerDown"` | Same values as `shockwaveBurst.triggerMode`. |
| `scope` | `"all" \| "activeOnly"` | `"activeOnly"` |  |
| `activationThreshold` | `number` | `0.025` |  |

#### `effects.gravityFallApart`

Makes a cell fall (accumulating `offsetY` under `gravity`) the moment it deactivates, instead of vanishing instantly. Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `gravity` | `number` | `0.0009` | Fall acceleration, px/ms². |
| `fallDurationMs` | `number` | `650` | How long the size/opacity fade-out takes once a cell starts falling. |
| `activationThreshold` | `number` | `0.025` |  |

#### `effects.constellationConnect`

Glows active cells near the pointer proportionally to how many nearby candidate cells are within `linkDistance` of them -- clustered groups glow more than isolated cells. Disabled by default.

| Option | Type | Default | |
|---|---|---|---|
| `radius` | `number` | `140` | Reach around the pointer considered. |
| `linkDistance` | `number` | `45` | Distance within which two cells count as "linked" for the glow boost. |
| `maxCandidates` | `number` | `120` | Bounds the pairwise-comparison cost -- never a full-grid scan. |
| `strength` | `number` | `1` | Glow boost multiplier. Clamped to `[0, 2]`. |
| `activationThreshold` | `number` | `0.025` |  |

#### `organicNoise`

| Option | Type | Default | |
|---|---|---|---|
| `radius` | `number` | `150` | Effect radius, moot when `falloff` is `"none"`. Default `150` (or the deprecated top-level `organicRadius`, if set). |
| `strength` | `number` | `0.4` | Displacement/size boost magnitude. Default `0.4` (or the deprecated top-level `organicStrength`, if set). |
| `speed` | `number` | `0.002` | Animation speed. Default `0.002` (or the deprecated top-level `organicSpeed`, if set). |
| `pattern` | `"waves" \| "perlin" \| "cells" \| "turbulence"` | `"waves"` | Noise algorithm. Default `"waves"` (the original, always-available pattern). |
| `scale` | `number` | `1` | Grain-size multiplier for the spatial frequency. Smaller = bigger blobs, larger = finer/more granular noise. |
| `position` | `"center" \| "follow-mouse"` | `"center"` | `"center"` (default) fixes the effect at the canvas center. `"follow-mouse"` recenters it on the pointer every frame (read fresh, no caching -- same pattern as `HoverInfluence`), turning it into an ambient "aura". Moot when `falloff` is `"none"` (no radial boundary to recenter). |
| `falloff` | `"radial" \| "none"` | `"radial"` | `"radial"` (default): smoothstep falloff from the center out to `radius`, as before. `"none"`: unbounded, full-canvas coverage -- an ambient background texture with no edge; `radius` is ignored for the falloff shape (still fine to leave set, just unused for bounding). |
| `seed` | `number` | `2654435769` | Deterministic seed for the `perlin`/`cells`/`turbulence` patterns (`"waves"` has no seed concept, unaffected). Default reproduces the original fixed output exactly. |

#### `textMask, and each one of textMasks`

| Option | Type | Default | |
|---|---|---|---|
| `id` | `string` |  | Explicit id for `maskTimeline` step references. Auto-generated (`text-1`, `text-2`, ...) if omitted. |
| `text` | `string` |  | The text to rasterize into a mask weight field. Required for the mask to register (masks with empty/missing text are dropped with a warning). |
| `centerX` | `number` |  | Center in px. Default: the middle of the canvas. |
| `centerY` | `number` |  | Center in px. Default: the middle of the canvas. |
| `font` | `string` |  | Full CSS font shorthand (e.g. `"bold 160px Arial"`). Takes precedence over `fontSize`/`fontFamily`/`fontWeight` if set; otherwise those 3 are composed into one. Default composed font uses `fontSize: 160`, `fontWeight: "bold"`, `fontFamily: "Arial"`. |
| `fontSize` | `number` |  | Only used when `font` is unset. Default `160`. |
| `fontFamily` | `string` |  | Only used when `font` is unset. Default `"Arial"`. |
| `fontWeight` | `string \| number` |  | Only used when `font` is unset. Default `"bold"`. |
| `strength` | `number` |  | How big the cells of the text get. Default `0.9`. |
| `blurRadius` | `number` |  | Softens the edges, in px. Default `2`. |
| `fit` | `number` |  | Share of the grid the text may take, from 0 to 1, whatever its size. Replaces `fontSize`; a `font` must be in px. |

#### `reveal`

| Option | Type | Default | |
|---|---|---|---|
| `mode` | `"instant" \| "typewriter"` |  | `"typewriter"` writes the text letter by letter. Default `"instant"`. |
| `charsPerSecond` | `number` |  | Default `12`. |
| `loop` | `boolean` |  | Starts again after a pause. Default `false`. |
| `startDelayMs` | `number` |  | Default `0`. |

#### `imageMask, and each one of imageMasks`

| Option | Type | Default | |
|---|---|---|---|
| `id` | `string` |  | Explicit id for `maskTimeline` step references. Auto-generated (`image-1`, `image-2`, ...) if omitted. |
| `src` | `string` |  | Bundler-resolved image URL. Required for the mask to register (masks with empty/missing `src` are dropped with a warning). |
| `centerX` | `number` |  | Center in px. Default: the middle of the canvas. |
| `centerY` | `number` |  | Center in px. Default: the middle of the canvas. |
| `fit` | `number` |  | Share of the grid the image may take, from 0 to 1, keeping its proportions. Replaces `scale`. |
| `scale` | `number` |  | Canvas pixels per image pixel. In a grid, default `3`. |
| `strength` | `number` |  | How big the cells of the image get. In a grid, default `1.5`. |
| `sampleMode` | `"alpha" \| "luminance" \| "threshold" \| "invert"` |  | What lights a cell: dark areas (`"invert"`, the default in a grid), light ones (`"luminance"`), opaque ones (`"alpha"`), or light ones over a `"threshold"`. Transparent areas are always off. |
| `threshold` | `number` |  | Only with `sampleMode: "threshold"`, from 0 to 1. Default `0.5`. |
| `blurRadius` | `number` |  | Softens the image, in px. Default `0`. |
| `dithering` | `boolean` |  | Adds a slight noise that hides bands of color. Default `false`. |
| `gap` | `number` |  | Grid cell spacing (world units). When provided, the mask buffer is generated at (up to) the source image's native resolution instead of tied 1:1 to the on-grid footprint (`scale`), and getInfluence() box-averages a gap-sized block per query instead of reading one pixel -- fixes fine detail being lost to nearest-neighbor decimation when a high-resolution image is displayed on a coarser grid. Omit to keep the previous (footprint == buffer resolution, single-pixel sampling) behavior unchanged. |

#### `maskTimeline`

| Option | Type | Default | |
|---|---|---|---|
| `enabled` | `boolean` |  | Default: `true` if any steps resolve (explicit, item-derived, or `autoMorph`-derived), `false` otherwise. |
| `autoplay` | `boolean` |  | Whether the timeline starts playing automatically once ready. Default `true`. |
| `loop` | `boolean` |  | Whether the timeline restarts from the first step after the last one completes. Default `true`. |
| `initialStep` | `number` |  | Which step index to start on. Clamped to the resolved step count. Default `0`. |
| `defaultHoldMs` | `number` |  | Fallback `holdMs` for any step that doesn't set its own. Default `2500`. |
| `items` | `MaskTimelineItemOptions[]` |  | Named mask assets available to reference from `steps[]` by `assetId`. When `steps[]` is omitted, also used to auto-generate steps in declaration order. |
| `steps` | `MaskTimelineStepOptions[]` |  | Explicit step sequence. Takes precedence over steps auto-generated from `items[]`. |

#### `defaultTransition`

| Option | Type | Default | |
|---|---|---|---|
| `mode` | `"morph" \| "fade" \| "dissolve" \| "travel"` |  | Default `"morph"`, or `maskTimeline.defaultTransition.mode` when set. |
| `durationMs` | `number` |  | Default `maskTimeline.defaultTransition.durationMs`, or `autoMorph.morphDurationMs` (1200) if that's also unset. |
| `seed` | `number` |  | Deterministic seed for the `dissolve` mode's per-cell randomized swap order. Default `maskTimeline.defaultTransition.seed` (1337), offset per step. |

#### `maskTimeline.steps[]`

| Option | Type | Default | |
|---|---|---|---|
| `mask` | `"image" \| "text"` |  | Alias for `maskType`, used only as a fallback hint when no `assetId`/`maskId` is given. |
| `assetId` | `string` |  | Preferred id lookup -- an explicit reference to a mask declared via `items[]`, `imageMask(s)`/`textMask(s)`, etc. |
| `masks` | `MaskTimelineStepMaskRefOptions[]` |  | Shows one image and one text at the same time, each with its `assetId` and an optional `blendMode`. Only the `"travel"` transition animates to or from these steps; the others cut. |
| `holdMs` | `number` |  | How long this step stays fully shown before transitioning to the next. Default `maskTimeline.defaultHoldMs` (2500). |
| `mode` | `"morph" \| "fade" \| "dissolve" \| "travel"` |  | Shorthand for `transition.mode` -- ignored if `transition.mode` is also set. |
| `durationMs` | `number` |  | Shorthand for `transition.durationMs` -- ignored if `transition.durationMs` is also set. |

#### `transition`

| Option | Type | Default | |
|---|---|---|---|
| `mode` | `"morph" \| "fade" \| "dissolve" \| "travel"` |  | Default `"morph"`, or `maskTimeline.defaultTransition.mode` when set. |
| `durationMs` | `number` |  | Default `maskTimeline.defaultTransition.durationMs`, or `autoMorph.morphDurationMs` (1200) if that's also unset. |
| `seed` | `number` |  | Deterministic seed for the `dissolve` mode's per-cell randomized swap order. Default `maskTimeline.defaultTransition.seed` (1337), offset per step. |

<!-- options:end -->

## Core Loop and Scheduler Semantics

- Simulation runs on fixed timestep updates.
- `timeScale` is applied at loop accumulation/scheduling level (not by scaling per-step simulation delta).
- `Time` exposes separate domains:
  - `time.simulationDelta` (fixed-step simulation delta)
  - `time.renderDelta` (raw frame render delta)
  - `time.elapsed` (simulated elapsed time)
- `Engine` exposes `getScheduler()` for deterministic phased tasks.
- Engine runtime tuning is explicit:
  - `quality` defines scheduling defaults (`low` | `medium` | `high`)
  - `loop` overrides expose fixed-step tuning (`fixedTimeStep`, `maxDelta`, `maxUpdatesPerFrame`)

Scheduler phases:
- `preUpdate`
- `update`
- `postUpdate`
- `preRender`
- `render`
- `postRender`

Example:

```ts
const scheduler = engine.getScheduler();

scheduler.add("metrics-pre", (delta) => {
  // fixed simulation delta
}, { phase: "preUpdate", priority: 0 });

scheduler.add("ui-render-hook", (renderDelta, alpha) => {
  // render-domain callback
}, { phase: "postRender", priority: 10 });

engine.getTime().timeScale = 0.5; // slow-motion by reducing update scheduling rate
```

Engine runtime tuning example:

```ts
const engine = new Engine({
  canvas,
  width: 1000,
  height: 700,
  quality: "high",
  loop: {
    fixedTimeStep: 12,
    maxDelta: 180,
    maxUpdatesPerFrame: 64
  }
});

console.log(engine.getQuality()); // "high"
console.log(engine.getLoopTuning()); // resolved runtime loop profile
```
