<p align="center">
  <img src="./kinepix-thumbnail.png" alt="Kinepix Thumbnail" width="980" />
</p>

# Kinepix

Interactive pixels for the web: a 2D grid engine for cards and backgrounds, and a WebGL2 field where the same pixels travel between shapes.

Kinepix gives you a runtime (`@kinepix/core`), an effect layer (`@kinepix/effects`) and a React integration (`@kinepix/react`) for pixel grids, plus an independent GPU engine with its own React entry (`@kinepix/gpu`).

## Why Kinepix

- Fast interactive pixel rendering with fixed-step runtime semantics.
- Flexible masks (text/image/hybrid) with timeline sequencing.
- Rich interactions: hover, ripple, magnetic hover, breathing, dissolve, shockwave, palette cycle.
- React-first DX with declarative components and hooks.
- Package split ready for scalable library use.

## Install

Recommended split packages:

```bash
npm install @kinepix/core @kinepix/effects @kinepix/react
```

GPU engine, which does not need the other packages:

```bash
npm install @kinepix/gpu
```

Compatibility aggregate package:

```bash
npm install kinepix
```

**Not yet published to npm.** These packages aren't on the public npm registry yet — the commands above describe the intended install once they are. Until then, see "Local Usage (Before Publishing)" below for how to consume this repo from another project today.

## Local Usage (Before Publishing)

The fastest way to use this in another project right now is `npm pack` + installing the generated tarballs directly — no publishing, no registry required.

### 1. Build and pack

From this repo's root:

```bash
npm run build:packages
npm pack --pack-destination ./dist-packs -w @kinepix/core
npm pack --pack-destination ./dist-packs -w @kinepix/effects
npm pack --pack-destination ./dist-packs -w @kinepix/react
npm pack --pack-destination ./dist-packs -w @kinepix/gpu
```

This produces `./dist-packs/kinepix-core-1.0.0.tgz`, `kinepix-effects-1.0.0.tgz`, `kinepix-react-1.0.0.tgz` and `kinepix-gpu-1.0.0.tgz` (version number matches whatever `package.json` currently has).

### 2. Install the tarballs together, in one command

In the consumer project (for the GPU engine, `kinepix-gpu-1.0.0.tgz` alone is enough):

```bash
npm install react react-dom \
  /path/to/kinepix-core-1.0.0.tgz \
  /path/to/kinepix-effects-1.0.0.tgz \
  /path/to/kinepix-react-1.0.0.tgz
```

**Install all three in a single `npm install` command, not one at a time.** `@kinepix/react`'s `package.json` declares `@kinepix/core`/`@kinepix/effects` as regular `dependencies` — if you install only the React tarball by itself, npm falls back to resolving those two from the public npm registry instead of using your local build. They have not been published there yet, so it would fail or, worse, pick up an unrelated package that uses the same name. Listing all the tarballs explicitly in one `npm install` call avoids this — npm resolves the internal `@kinepix/*` dependency links from what you gave it, not the registry.

Only using the vanilla `@kinepix/core`/`@kinepix/effects` API (no React)? Drop the `react react-dom` and the React tarball from the command above.

### 3. Re-sync after making changes

This is a snapshot, not a live link — after changing source in this repo, repeat steps 1-2 (rebuild, repack, reinstall) to pick up the changes in the consumer project. For faster iteration on a single machine, `npm link` or a `file:` dependency in the consumer's `package.json` are lower-friction alternatives worth considering, at the cost of being a less exact match for what a real npm install would look like.

## Quick Start (React)

```tsx
import { PixelGridCanvas } from "@kinepix/react";

export default function App() {
  return (
    <PixelGridCanvas
      width={900}
      height={520}
      preset="card-soft"
      onRipple={(e) => console.log("ripple", e.x, e.y)}
    />
  );
}
```

`@kinepix/react` ships a `"use client"` directive on its bundle — every component/hook in it is client-only (canvas, refs, effects), so it's safe to import directly in a Next.js App Router Server Component tree without wrapping it yourself.

For framework setup (Next.js/Vite/CRA), the responsive-canvas footgun, the full prop/hook reference, a cookbook of common use cases, and troubleshooting, see the dedicated **[`@kinepix/react` guide](packages/react/README.md)**.

## Quick Start (Vanilla)

```ts
import { Engine } from "@kinepix/core";
import { PixelGridEffect } from "@kinepix/effects";

const canvas = document.getElementById("app") as HTMLCanvasElement;
const width = 1000;
const height = 700;

const engine = new Engine({ canvas, width, height });
const grid = new PixelGridEffect(engine, width, height, {
  colors: ["#334155", "#475569", "#64748b"],
  gap: 6,
  expandEase: 0.08,
  breathSpeed: 1
});

engine.addEntity(grid);
engine.start();
```

For the full React usage ladder (easy/medium/advanced), the complete component/hook reference, and overlay behavior notes, see the **[`@kinepix/react` guide](packages/react/README.md)**.

## Which One Should I Use?

- **`PixelGridEffect` / `PixelGridCanvas` / `PixelCard`**: pixels stay in a grid and react to the pointer. Canvas 2D, light, several per page. For cards and backgrounds.
- **`PixelField`** (`@kinepix/gpu`): pixels travel in 3D between text, images and solids. WebGL2, one main scene per page, needs a fallback. For heroes and scroll stories.

See the [comparison](packages/gpu/README.md#pixelfield-or-pixelgrideffect).

## Package Split

- `@kinepix/core`: engine lifecycle, loop, scene, renderers, input.
- `@kinepix/effects`: `PixelGridEffect`, masks, influences, timeline runtime.
- `@kinepix/react`: hooks/components/helpers for declarative integration.
- `@kinepix/gpu`: WebGL2 pixel field, with React in `@kinepix/gpu/react`. Independent from the others.

## Documentation Map

- Full `@kinepix/react` guide (setup, concepts, reference, cookbook, troubleshooting): `packages/react/README.md`
- `@kinepix/gpu` guide (shapes, scroll, React, performance, accessibility): `packages/gpu/README.md`
- Vanilla `core`/`effects` API and examples: `API.md`
- Migration notes: `MIGRATION.md`
- Release notes: `CHANGELOG.md`
- Benchmarks: `BENCHMARKS.md`
- Release workflow: `RELEASE.md`
- Release checklist: `RELEASE_CHECKLIST.md`

## Architecture

- `core`: engine lifecycle, loop, timing.
- `scene`: entity update/render traversal.
- `renderers`: abstraction + Canvas2D implementation.
- `influences`: reusable influence primitives.
- `entities`: high-level effects (`PixelGridEffect`).
- `entities/pixel-grid/internal`: private runtime modules (not public API).

## Development Scripts

- `npm run dev`: open the playground, a test bench for both engines: scenes, A/B comparison, sweeps of any option, and code export.
- `npm run test:playground`: open every scene and sweep every option in Chrome.
- `npm run test`: run Vitest.
- `npm run test:coverage`: run Vitest with coverage (`@vitest/coverage-v8`, report in `coverage/`).
- `npm run lint`: ESLint checks.
- `npm run format`: apply Prettier formatting.
- `npm run typecheck`: TypeScript checks (`tsc --noEmit`).
- `npm run build`: build aggregate package.
- `npm run build:packages`: build `@kinepix/core`, `@kinepix/effects`, `@kinepix/react`.
- `npm run build:all`: build packages + aggregate.
- `npm run verify`: lint + tests + build + typecheck.
- `npm run bench:pixelgrid`: PixelGrid benchmark suite.
- `npm run release:check`: full pre-release verification.

## Runtime Notes

- Fixed timestep loop with tunable runtime profile.
- `PixelGridEffect.setDrawer(createGridDrawer())` draws with WebGL2 (`@kinepix/gpu`), and falls back to Canvas 2D by itself.
- `PixelGridEffect` supports `resize(width, height)` and `setOptions(config)`, both without restarting.
- React wrappers recreate effect instances automatically when resolved `gridConfig` or `influenceOptions` changes.
- Use `effectKey` only when you need an explicit remount/reset boundary.

## Project Status

- Stable API baseline for core runtime + `PixelGridEffect`.
- v1.1 Phase 1 to Phase 10 completed.
- Current focus: v1.2 planning backlog and next feature set.

## License

MIT
