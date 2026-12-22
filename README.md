<p align="center">
  <img src="./kinepix-thumbnail.png" alt="Kinepix Thumbnail" width="980" />
</p>

# Kinepix

High-performance 2D pixel simulation engine for browser apps and modern UI frameworks.

Kinepix gives you a production-ready runtime (`@kinepix/core`), a powerful effect layer (`@kinepix/effects`), and a React integration package (`@kinepix/react`) to build interactive pixel surfaces fast.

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
```

This produces `./dist-packs/kinepix-core-1.0.0.tgz`, `kinepix-effects-1.0.0.tgz`, and `kinepix-react-1.0.0.tgz` (version number matches whatever `package.json` currently has).

### 2. Install all three tarballs together, in one command

In the consumer project:

```bash
npm install react react-dom \
  /path/to/kinepix-core-1.0.0.tgz \
  /path/to/kinepix-effects-1.0.0.tgz \
  /path/to/kinepix-react-1.0.0.tgz
```

**Install all three in a single `npm install` command, not one at a time.** `@kinepix/react`'s `package.json` declares `@kinepix/core`/`@kinepix/effects` as regular `dependencies` — if you install only the React tarball by itself, npm falls back to resolving those two from the public npm registry instead of using your local build. That fallback isn't just a dead end either: `@kinepix/core` (and the unscoped `kinepix` name) are already registered on npm by unrelated third parties, so npm would silently install the wrong package instead of erroring. Listing all the tarballs explicitly in one `npm install` call avoids this — npm resolves the internal `@kinepix/*` dependency links from what you gave it, not the registry.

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

## Package Split

- `@kinepix/core`: engine lifecycle, loop, scene, renderers, input.
- `@kinepix/effects`: `PixelGridEffect`, masks, influences, timeline runtime.
- `@kinepix/react`: hooks/components/helpers for declarative integration.

## Documentation Map

- Full `@kinepix/react` guide (setup, concepts, reference, cookbook, troubleshooting): `packages/react/README.md`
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

- `npm run dev`: run the vanilla playground (`@kinepix/core`/`effects`) with Vite.
- `npm run dev:react`: run the React playground (`@kinepix/react` components/hooks) with Vite — manual QA surface for `PixelGridCanvas`/`PixelCard`/presets/hover/ripple/breathing.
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
- `PixelGridEffect` supports `resize(width, height)`.
- React wrappers recreate effect instances automatically when resolved `gridConfig` or `influenceOptions` changes.
- Use `effectKey` only when you need an explicit remount/reset boundary.

## Project Status

- Stable API baseline for core runtime + `PixelGridEffect`.
- v1.1 Phase 1 to Phase 10 completed.
- Current focus: v1.2 planning backlog and next feature set.

## License

MIT
