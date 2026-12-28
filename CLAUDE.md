# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Kinepix: a 2D canvas pixel-grid simulation/effects engine and an independent WebGL2 engine, split into five publishable npm packages.

- `@kinepix/core` (`packages/core`): engine lifecycle, fixed-step loop, scheduler, scene graph, renderer abstraction, input.
- `@kinepix/effects` (`packages/effects`): `PixelGridEffect` — the actual product: an interactive grid of pixels driven by hover/ripple/mask/breathing/post-effect systems.
- `@kinepix/react` (`packages/react`): the `PixelGrid` component and the `usePixelGrid` hook. A thin layer over `kinepix`.
- `@kinepix/gpu` (`packages/gpu`): `createPixelField` — a WebGL2 field where the same pixels travel between shapes. Independent from `core` (own canvas, context and loop).
- `kinepix` (`packages/kinepix`): `createPixelGrid`, the grid ready for a page, without React. Depends on `core`, `effects` and `gpu`, and re-exports the first two. The root `package.json` is private and is not published. All packages share one version.

There is also `playground/` (`npm run dev`, not published): a Vite + React test bench for both engines, running against package source. Everything derives from a schema: `playground/src/model/grid-options.ts` and `field-options.ts` declare each option once (path, type, range, default), and controls, exported code, share links, sweeps and tests come from it. `model.test.ts` fails when a `PixelGridConfig` option is missing from the schema or its default differs from the library's, so **adding an option to the library means adding one line there**. `scenes.ts` holds the starting points; between them they must turn on every effect. For new GPU shapes, see `shapes.ts` and `SHAPE_KINDS`. `examples/` has the two small pages for `@kinepix/gpu` (the parity port and a React one). None of these check packaging: that is `npm run smoke:consumer` and `smoke:next`. Root `tsconfig.json` sets `"jsx": "react-jsx"` so that Vite picks the automatic JSX runtime for `playground/` and `examples/`.

`packages/core/src` and `packages/effects/src` are the single source of truth for their respective packages — there is no mirrored/duplicated copy elsewhere. 

Vitest and `tsconfig.json` alias `@kinepix/core`/`@kinepix/effects`/`@kinepix/gpu`/`@kinepix/react` to `packages/*/src/index.ts` (not `dist`), so tests and typechecking always run against source, never stale builds.

## Commands

Run from repo root (npm workspaces; `packages/*` are workspaces).

```bash
npm run dev                    # playground: test bench for both engines (playground/)
npm run test:playground        # opens every scene and sweeps every option of the playground in Chrome (-- --software to draw without a graphics card)
npm run test                   # vitest (watch)
npm run test:ci                # vitest run (single pass, used in CI)
npx vitest run <path>          # run a single test file
npm run test:visual            # visual baseline snapshot test only (see note below)
npm run lint                   # ESLint (flat config, eslint.config.mjs)
npm run format                 # Prettier --write
npm run typecheck              # tsc of the packages, examples and playground, the types of React 18, and the examples of the guides
npm run build                  # tsup build of the five packages, in publish order
npm run verify                 # lint + test + build + typecheck — run this before considering work done
npm run bench:pixelgrid        # perf benchmark suite (builds packages first, packs tarballs, runs synthetic scenarios)
npm run bench:transition       # mask-transition perf benchmark suite
npm run bench:chrome           # update + real drawing in Chrome, densities 1 and 2 (-- --detail per feature, -- --gpu Canvas 2D against WebGL2)
npm run dev:gpu                # Vite page for @kinepix/gpu (examples/prototype), against the built package
npm run dev:gpu:react          # Vite page for @kinepix/gpu/react (examples/react)
npm run smoke:next             # installs the React packages in a new Next.js App Router app, builds it and opens it in Chrome (network)
npm run check:size             # gzip limits of every package (scripts/check-package-size.mjs), after building
npm run check:packages         # publint and attw on every package, after building
npm run check:performance      # alarm for large losses of speed, after building
npm run test:drawers           # draws every grid scene with Canvas 2D and WebGL2 and compares them, in Chrome
npm run test:gpu               # @kinepix/gpu checks that need a real browser (lifecycle, context loss, images, reduced motion)
npm run parity                 # builds gpu + example and compares it with reference/prototype (Chrome or CHROME_PATH; --interaction adds pointer/pulse captures when calling scripts/parity.mjs directly)
npm run release:check          # full pre-publish gate: verify + docs check + pack dry-run + tarball verify + consumer smoke test
```

ESLint's `react-hooks` rules are intentionally scoped to just `rules-of-hooks` (error) + `exhaustive-deps` (warn) for `packages/react/src` — see the comment in `eslint.config.mjs`. The plugin's v7 "recommended" preset also bundles newer React Compiler-readiness rules (`refs`, `set-state-in-effect`, `purity`, ...) that flag several existing, working, tested patterns in this package; adopting those is a deliberate future decision, not something silently enforced by the lint baseline. Prettier is configured but the existing codebase has **not** been reformatted with it yet (`npm run format` would touch ~119 files) — treat that as a separate, deliberate, isolated change if/when it happens, not something to mix into unrelated diffs.

### Updating the visual baseline snapshot

`packages/effects/src/entities/pixel-grid/visual-baseline.test.ts` has a deterministic snapshot of PixelGrid runtime output. Only regenerate intentionally:

```bash
npx vitest run packages/effects/src/entities/pixel-grid/visual-baseline.test.ts -u
```

## Architecture

### Core runtime (`packages/core/src`)

`Engine` (`core/Engine.ts`) owns a `GameLoop`, `Scene`, `InputSystem`, `Time`, `Scheduler`, and `Camera2D`, and wires them together:

- `GameLoop` is a fixed-timestep accumulator loop (`requestAnimationFrame` driven): it calls `frame(fixedTimeStep)` zero or more times per rAF tick (capped by `maxUpdatesPerFrame`, delta clamped by `maxDelta` to avoid the spiral of death), then calls `onRender(alpha, renderDelta)` once with an interpolation `alpha` for the leftover accumulator fraction.
- `quality` (`"low" | "medium" | "high"` on `EngineOptions`) selects loop-tuning defaults (`fixedTimeStep`/`maxDelta`/`maxUpdatesPerFrame`); explicit `loop` options always override quality defaults. Inspect via `engine.getQuality()` / `engine.getLoopTuning()`.
- `Scheduler` runs registered tasks in six ordered phases per frame: `preUpdate → update → postUpdate → preRender → render → postRender`, each phase sorted by `priority` then registration order. `Engine.update()`/`render()` interleave `Scene.update/render` between the scheduler phases.
- `Scene`/`Entity` is a flat entity list with `update(delta)` / `render(renderer, alpha)` / `onDestroy()` lifecycle — no hierarchy/transform tree beyond `Transform.ts`.
- Frames that would look the same are not drawn (`DrawnFrame.ts`): every active entity must return the number of the last frame from `getRenderVersion`, with the same camera, background and size, and no drawing tasks in the scheduler. The default is `null`, always drawn. Anything new that changes what `PixelGridEffect` draws must change `picture` or set `moving` in the runtime controller.
- `IRenderer`/`Renderer`/`Canvas2DRenderer` abstract the draw target; only a Canvas2D implementation exists today (`rendererFactory` in `EngineOptions` allows swapping it).

### Effects layer (`packages/effects/src`)

`PixelGridEffect` (`entities/PixelGridEffect.ts`) is an `Entity` that is almost entirely a thin facade: construction resolves config (`normalizeConfig.ts` → `resolvePixelGridConfig`, which fills defaults, validates masks/timeline references, and collects non-fatal `warnings` logged via `console.warn`) and delegates everything to `createPixelGridRuntimeController` (`entities/pixel-grid/internal/runtime-controller.ts`), which composes the real systems:

- `runtime-state.ts` — mutable per-instance state (active/recycled ripple pools, mask weight caches, reactive time).
- `resize()` works in place: the controller swaps its cell buffer and carries surviving cells over by column/row (`createResizeMap`/`copySurvivingCells`); masks, ripples, timeline and post-effects keep their state. A post-effect that stores per-cell or grid-extent state must implement `PixelGridPostEffect.resize`.
- `setOptions()` applies a complete new config in place. `mask-set.ts` reuses mask influences by id (an image reloads only if `src` changes), the state machine continues through `getProgress`/`resume`, noise keeps its clock through `continueFrom`, and post-effects get their options object overwritten, then `configure()` for anything derived from it. A new option must work there too: read it on every frame, or refresh it in one of those places.
- `frame-gate.ts` skips frames in which nothing can change. Anything new that moves on its own must say so: an influence by not having `getVersion`, a post-effect by `isIdle` returning false, anything else in `isStill` of the runtime controller. Clocks advance on skipped frames.
- `PixelCellBuffer` (`internal/cell-buffer.ts`) — structure-of-arrays cell storage: one `Float32Array` per numeric field (`x`, `y`, `size`, `previousSize`, `targetSize`, `offsetX`/`previousOffsetX`, `offsetY`/`previousOffsetY`, `opacity`/`previousOpacity`, `breathPhase`, `breathOffset`), plus `color`/`baseColor: Uint32Array` (numbers of `buffer.colors`, a `ColorTable`; CSS text only at draw time), plus scalar `count`/`gap`/`maxSize` (there is no per-cell `PixelCell` object — this replaced an array-of-structs design in a later performance pass). `createCellBuffer(columns, rows, gap, colors)` builds it in one fused `x`-outer/`y`-inner loop (`index = x * rows + y`, matching `getCellIndex` everywhere else) — the exact `Math.random()` call order/count per cell (color, then breathPhase, then breathOffset) is load-bearing for `visual-baseline.test.ts`'s seeded snapshot, so don't split it into per-field passes. Per-cell operations are free functions taking `(buffer, index, ...)` — `getBreathFactor`, `getInterpolatedSize/OffsetX/OffsetY/Opacity` — matching the rest of `internal/`'s function-over-class convention, not methods on a class.
- `InfluenceManager` (`influences/InfluenceManager.ts`) — holds `Influence` instances (`HoverInfluence`, `RippleInfluence`, `OrganicNoiseInfluence`, mask influences), each with spatial bounds + a blend mode (`max`/`add`/`multiply`/`override`). Noise uses the batch form `getColumn` (`influences/noise-columns.ts`), which must match `getInfluence` to the last bit (`noise-columns.test.ts`). Each frame it splats every influence's contribution onto `buffer.targetSize[i]` for cells inside its bounds, tracks whether anything was actually written (`touchedAny`), and only if so runs `compressField` (soft saturation curve) and, when `enableSmoothing` (the default), a neighborhood smoothing pass — both skipped as a no-op-preserving optimization on frames where no influence touched the grid.
- `influences/Masks/*` — `TextMaskInfluence`, `ImageMaskInfluence` (rasterize text/image to a weight field), `MorphMaskInfluence` (interpolates between two mask weight fields), `MaskInfluence` (shared base). `MaskInfluence.getInfluence()` box-averages a block of the mask's buffer per query rather than reading one pixel — `bufferWidth`/`bufferHeight` (buffer sampling resolution) are decoupled from `width`/`height` (world-space footprint, still what `getBounds()`/`scale` control). `ImageMaskInfluence` opts into this when constructed with a `gap` (the grid's `runtime-controller.ts` always passes one), generating its buffer at up to the source image's native resolution instead of tied 1:1 to the on-grid footprint — fixes fine detail being lost to nearest-neighbor decimation on high-resolution images. Omitting `gap` reproduces the old single-pixel-read behavior exactly.
- `internal/mask-state-machine.ts` + `internal/timeline-transition-mask.ts` — (`TimelineTransitionMaskInfluence.isRunning` stops its clock while the sequence is paused; `seek` moves any transition to a moment, in both directions) drive the declarative mask timeline (sequenced steps with hold/transition durations, `morph`/`fade`/`dissolve`/`travel` transition modes), independent of React.
- `internal/travel.ts` — the `travel` transition. The pixels in the air are a second layer, a `PixelCellBuffer` with `moves: true` drawn over the grid, so `render` and the drawers take a list of layers. Cells go out when their pixel leaves and take its color, size and breathing phase when one lands; that is what avoids jumps. It is prepared in parts (a generator) during the last `PREPARE_MS` of the previous step. A post-effect works on it through `applyToTravelers`; one with state per cell may need `onLeave`/`onLand`.
- `internal/mask-weight-cache.ts`, `interaction-coordinator.ts` (hover/magnetic-hover/ripple passes), `breathing-system.ts`, `effects/pipeline.ts` (post-effects: `paletteCycle`, `dissolve`, `shockwaveBurst`) — each is a standalone pure-ish function module composed by `update-pipeline.ts`'s `runPixelGridUpdatePipeline`. `runtime-controller.ts` fuses the hover and breathing passes into one full-grid loop (`applyHoverAndBreathingPass`) whenever no ripples are active — the moment a ripple is triggered it falls back to the unfused hover → ripple → breathing sequence, since a ripple can change a cell's `targetSize` in a way that must be visible to breathing's gate before breathing runs.
- `internal/projection.ts` — `depth`. `GridTilt` holds the tilt; `project()` places a cell on the canvas and is only applied when drawing (`render-pass.ts`, and the same formula in the shader of `@kinepix/gpu`), so the simulation knows nothing about it. The grid is larger than the canvas by a margin: in the runtime controller `width`/`height` are the ones of the grid and `canvasWidth`/`canvasHeight` the ones of the canvas. Everything that reacts to the pointer must read the controller's `pointer`, which is already in grid coordinates, never `engine.mouse`.
- `render-pass.ts` — the actual draw loop: iterates the `PixelCellBuffer` arrays in parallel by index, applies render-alpha interpolation inline, does viewport culling and a naive same-color/opacity dedup before `fillRect`. This is the render hot path (see Performance notes), unless a drawer is set (`drawer.ts`, `setDrawer`): then the drawer goes first, and this runs only when it returns false. Both must give the same picture (`npm run test:drawers`).

Everything under `entities/pixel-grid/internal/` is explicitly private runtime detail, not public API (per README's Architecture section) — don't add new public exports there without updating `PixelGridEffect`'s facade surface instead.

- `entities/custom-effect.ts` is public: `defineEffect` and the types of what an effect may touch (`Cells`, `GridCells`). That list is a promise; the rest of the buffer is private. `internal/effects/custom-effects.ts` runs them after the built-in ones, recognizes them by name, and turns off the ones that throw. Their colors go through `ColorTable.addTemporary`, which reuses numbers so that animated colors do not fill the table: use it only for colors that last one frame.

### GPU engine (`packages/gpu/src`)

- `PixelField.ts` owns the canvas, WebGL2 context, loop, pointer, pulses and stats. JavaScript only sends uniforms: the simulation runs on the GPU through transform feedback (`gl/simulation.ts`, two alternating state buffers) and one `drawArrays(POINTS)` draws everything.
- `Shape.build` returns exactly `count` points on the CPU, only when shapes, count or aspect change. After creation, `buildSteps` (a generator) is run in turns of a few ms by `scheduleBuild`, and `show` swaps everything at once; the old shapes keep moving meanwhile. There is no Web Worker because shapes are user functions, which cannot be sent to one. `ShapeBuilder.pack` sorts them by x plus a random offset; that order is what makes the motion look like a flock.
- `Shape.load` covers fonts and images. A shape that is not available leaves its place to the previous one (`availableShapes`).
- `gl/context.ts` tracks who owns each canvas and frees contexts on `destroy`; a canvas can be reused right away (React StrictMode) or after its context was released. `quality.ts` only lowers the count, so it cannot oscillate.
- `motion` flags on each shape (tilt, spin, pitch, waves, breathe) become uniforms, so shaders know nothing about specific shapes. Demo content (landscape, machine, waves) lives in `examples/prototype`.
- `src/grid` draws the cells of a `PixelGridEffect` (`createGridDrawer`, plugged in with `effect.setDrawer`). It knows the cell buffer only by its structure, so the package still does not depend on the others. All grids share one hidden WebGL canvas (`surface.ts`) and copy the result to their own 2D canvas; that is why falling back to Canvas 2D can happen on any frame: `draw` just returns false. Cells are points, not instanced quads (50 times slower without a graphics card). Coverage is the exact area; compare against a canvas created with `willReadFrequently`, because Chrome rounds corners differently on the graphics card.
- `reference/prototype` is the visual source of truth and must not change. The order and number of `random()` calls is part of the result: run `npm run parity` after any change here.

- `src/react` is a second entry, `@kinepix/gpu/react` (`PixelField`, `usePixelField`, `useScrollProgress`), with React as an optional peer. It imports `@kinepix/gpu` as external so both entries share one engine. `progress` can be a function or ref read on every frame; the canvas has `pointer-events: none` and the pointer is read from the window.

### Page layer (`packages/kinepix/src`) and React (`packages/react/src`)

- `resolve.ts` is the heart: a pure function from the options to the `config` and `influenceOptions` of `PixelGridEffect`. Layers, weakest first: preset, theme, options, state (`looks.ts` holds the data). It also chooses defaults that differ from the library because they work better in a page: masks fit, noise covers the canvas, reactive hover when an option needs it, transparent background.
- `createPixelGrid.ts` creates the engine and the effect, and `apply()` brings them to the current options: `effect.setOptions` when the resolved setup changes by value, and `use(name, values, start)` for what is turned on and off by itself (pointer, ripples, scroll, `appear`, drawing). Options written inline are fine. Anything new that listens or observes must be undone in `destroy`.
- The pointer is read on the window and passed with `engine.getInput().setPointer`, because the canvas is usually behind the content (`internal/backdrop.ts`, or `PixelGrid.tsx` in React: a negative `z-index` inside an isolated container).
- In React, `usePixelGrid` only creates the grid, calls `setOptions` on every render and destroys it. Changing `quality` creates a new one.
- A new effect or option of the library needs its entry in `types.ts` (and `EFFECTS` in `resolve.ts`). The playground test "every grid option reaches the library" fails if it gets lost.
- The `ts` and `tsx` examples of the READMEs, and those of `Docs/REACT.md`, are compiled by `scripts/check-doc-examples.mjs`, part of `npm run typecheck`. `packages/gpu/README.md` is not.

### Config resolution pattern

Nearly everything follows the same shape: a `*Options` (all-optional, user-facing) type is normalized by a `resolve*`/`normalize*` function into a `Resolved*` (all-required, internal) type, collecting `warnings: string[]` for anything invalid/ignored rather than throwing. When adding a new config option, follow this pattern rather than reading raw `config.foo` deep in runtime code.

`normalizeConfig.ts` (`resolvePixelGridConfig`, in `@kinepix/effects`) is the **single authority** for `PixelGridConfig` defaults, clamping, and validation (including mask id generation — `normalizeMaskCollections` is the only place ids are invented, `image-1`/`text-1`-style; plural array entries register before the singular prop, which is appended last). `PixelGridEffect`'s constructor always calls it, so this applies uniformly whether a consumer goes through React or constructs `PixelGridEffect` directly.

`check-config.ts` runs first inside `resolvePixelGridConfig`: it drops non-finite numbers and unknown enum values (add new enums to `CHOICES`), and filters colors a canvas cannot draw.

## Performance notes (relevant before optimizing)

- The update/render hot path is structure-of-arrays (`PixelCellBuffer`, parallel `Float32Array`s + a per-frame closure-based pipeline, no per-cell heap objects, no per-cell method calls) — see `internal/cell-buffer.ts`. This replaced an earlier array-of-structs `PixelCell[]` design; per-cell state lives in `buffer.field[index]`, and per-cell logic is free functions, not methods.
- The update pipeline (`update-pipeline.ts`) fuses/gates several full-grid passes rather than running each unconditionally: reset works on whole arrays (`resetCells`); hover + breathing share one loop whenever no ripple is active; `InfluenceManager`'s `compressField`/`smoothField` are skipped entirely on frames where no influence actually wrote anything (`touchedAny` gate). Keep this in mind before "optimizing" by adding another full-grid pass — check whether it can be folded into an existing one first.
- `InfluenceManager.apply` iterates influences and, per influence, iterates its full bounding-box of cells — cost scales with influence count × affected area, not total grid size, but there is no spatial index beyond the axis-aligned bounding box → column/row clamp.
- `render-pass.ts` dedups `fillStyle`/`globalAlpha` canvas state changes only between *consecutive* cells in array order; cells aren't sorted/batched by color, so in practice this rarely dedups more than a few neighbors. Render batching/draw-order work was deferred on the belief that update dominated render by ~20-30x. That was wrong: the Node suites use a fake canvas with an empty `fillRect`. With real drawing (`npm run bench:chrome`, CPU raster), render costs more than update — see `BENCHMARKS.md`.
- Baseline numbers and how to reproduce them live in `BENCHMARKS.md`; use `npm run bench:pixelgrid` / `npm run bench:transition` (both build packages and benchmark from packed tarballs, not source) before/after perf work.

## Docs map (read before duplicating info into answers)

- `README.md` — install/usage/quick start, package split summary.
- `API.md` — `core`/`effects` without React, and the table of every grid option. The table is generated from the comments in `types.ts`: after changing an option run `node scripts/options-reference.mjs` (`typecheck` fails if it is out of date).
- `MIGRATION.md` — versioned history of breaking/behavioral changes, newest first; check this before assuming an option still works as originally shipped.
- `Docs/REACT.md` — guide of `PixelGrid`, in Spanish; `packages/react/README.md` is the short one, in English.
- `packages/gpu/README.md` — `@kinepix/gpu` guide, including when to use it instead of `PixelGridEffect`.
- `CHANGELOG.md`, `RELEASE.md`, `RELEASE_CHECKLIST.md` — release notes and the exact publish order (`core` → `effects` → `gpu` → `kinepix` → `react`, enforced by dependency direction).
- Publishing: `.github/workflows/release.yml` (by hand, npm trusted publishing: do not rename the file) runs `scripts/release/publish.mjs`. `npm run release:version -- <version>` sets the version of the five packages.
- `BENCHMARKS.md` — benchmark suites and how to read results.

## Testing conventions

- Tests are colocated (`Foo.ts` + `Foo.test.ts`) directly under `packages/{core,effects,gpu,react}/src`.
- `vitest` environment is `jsdom` with `globals: true` (see `vite.config.ts`), and resolves `@kinepix/*` to package `src`, so tests never depend on built `dist` output.
- CI (`.github/workflows/ci.yml`) runs, in order: `Lint` → `npm audit --omit=dev` → `test:coverage` (with minimums, includes the visual baseline) → `build` → `check:use-client` → `check:size` → `check:performance` → `check:packages` → `typecheck` → `release:docs:check` → `release:pack:verify` → `smoke:consumer`. Other jobs: `gpu-browser` runs `parity` (uploads `parity-out/` if it fails), `test:gpu` and `smoke:next` in Chrome; `playground` runs `test:playground` and `test:drawers`; `browsers` opens the scenes in Firefox and WebKit. Reproduce locally with `npm run verify` (covers `Lint`/`test:ci`/`build`/`typecheck`) plus `npm run check:use-client` (after any build that includes `packages/react`, asserts `packages/react/dist/index.js`/`index.mjs` start with `"use client";` — see `packages/react/tsup.config.ts`'s `banner` option; without it, Next.js App Router consumers get a build error importing any component) and `npm run test:visual` for the visual gate.
