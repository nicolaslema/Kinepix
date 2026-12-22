# Kinepix API

This document focuses on the stable, vanilla `@kinepix/core`/`@kinepix/effects` public API (framework-agnostic) for the current v1 baseline plus v1.1 runtime hardening. For `@kinepix/react`, see [`packages/react/README.md`](packages/react/README.md). For the WebGL2 engine, see [`packages/gpu/README.md`](packages/gpu/README.md).

## Packages

- `@kinepix/core`: engine lifecycle, scene, renderer, input
- `@kinepix/effects`: `PixelGridEffect` + influences/masks
- `@kinepix/react`: React hooks/components + presets/declarative helpers

## Package Boundary Rules

- Source-of-truth implementation lives in `packages/*/src` (`@kinepix/core`, `@kinepix/effects`, `@kinepix/react`).
- Root `src/index.ts` is a thin re-export used to build the aggregate `kinepix` compatibility package; it has no implementation of its own.

## Core + Effects (manual)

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

### `MorphMaskInfluence` (manual/advanced)

`@kinepix/effects` exports `MorphMaskInfluence`, a standalone `Influence` that continuously interpolates between two other mask sources over a fixed duration:

```ts
import { MorphMaskInfluence, TextMaskInfluence, ImageMaskInfluence } from "@kinepix/effects";

const morph = new MorphMaskInfluence(maskA, maskB, /* durationMs */ 1200);
// morph.isAlive() is true until the interpolation finishes (t reaches 1)
```

This is independent of the declarative `maskTimeline` system (`PixelGridConfig.maskTimeline`, driven through React presets/`gridConfig` or direct config) — that system uses `TimelineTransitionMaskInfluence` internally, not `MorphMaskInfluence`. `MorphMaskInfluence` is for consumers building a scene manually against `@kinepix/core`/`@kinepix/effects` who want a one-off continuous blend between two mask sources without going through the timeline config.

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

## React

The full `@kinepix/react` reference (hooks, components, prop tables, `influenceOptions`, `PixelGridConfig`, examples, compatibility notes) has moved to a dedicated guide: **[`packages/react/README.md`](packages/react/README.md)**. This document covers `core`/`effects` (vanilla, framework-agnostic usage) only, above.
