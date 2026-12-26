<p align="center">
  <img src="./kinepix-thumbnail.png" alt="Kinepix Thumbnail" width="980" />
</p>

# Kinepix

Interactive pixels for the web: a 2D grid engine for cards and backgrounds, and a WebGL2 field where the same pixels travel between shapes.

Two ways to use it, both for React and for plain JavaScript:

- **`PixelGrid`**: a grid of pixels that reacts to the pointer, draws texts and images, and turns one into another.
- **`PixelField`**: hundreds of thousands of pixels that travel in 3D between shapes.

## Why Kinepix

- **Simple in React:** one component that fills its container, one prop per feature, and live updates.
- **Fast:** a 1920 x 1080 canvas with 57,600 cells takes about 6 ms per frame, of which WebGL2 drawing is less than 1 (Chrome, RTX 5080). Canvas 2D takes over where WebGL2 is not available.
- **Expressive:** noise, ripples, magnetic pointer, breathing, depth and 11 effects that combine with each other.
- **Considerate:** respects reduced motion, stops off screen, and does almost nothing at rest.

## Install

```bash
npm install @kinepix/react   # PixelGrid, for React
npm install @kinepix/gpu     # PixelField, for React or not
npm install @kinepix/effects @kinepix/core   # the grid without React
```

`kinepix` is a single package with `core` and `effects` together.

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

In the consumer project (for `PixelField`, `kinepix-gpu-1.0.0.tgz` alone is enough):

```bash
npm install react react-dom \
  /path/to/kinepix-core-1.0.0.tgz \
  /path/to/kinepix-effects-1.0.0.tgz \
  /path/to/kinepix-gpu-1.0.0.tgz \
  /path/to/kinepix-react-1.0.0.tgz
```

**Install all four in a single `npm install` command, not one at a time.** `@kinepix/react`'s `package.json` declares the other three as regular `dependencies` — if you install only the React tarball by itself, npm falls back to resolving those from the public npm registry instead of using your local build. They have not been published there yet, so it would fail or, worse, pick up an unrelated package that uses the same name. Listing all the tarballs explicitly in one `npm install` call avoids this — npm resolves the internal `@kinepix/*` dependency links from what you gave it, not the registry.

Only using the vanilla `@kinepix/core`/`@kinepix/effects` API (no React)? Drop the `react react-dom` and the React tarball from the command above.

### 3. Re-sync after making changes

This is a snapshot, not a live link — after changing source in this repo, repeat steps 1-2 (rebuild, repack, reinstall) to pick up the changes in the consumer project. For faster iteration on a single machine, `npm link` or a `file:` dependency in the consumer's `package.json` are lower-friction alternatives worth considering, at the cost of being a less exact match for what a real npm install would look like.

## Quick Start (React)

```tsx
import { PixelGrid } from "@kinepix/react";

export default function App() {
  return (
    <PixelGrid preset="card-soft" text="HELLO" style={{ height: 520 }} onRipple={([x, y]) => console.log("ripple", x, y)}>
      <button>Your content goes inside</button>
    </PixelGrid>
  );
}
```

It fills its container, updates live when a prop changes, and works in a Next.js App Router Server Component tree. See the **[`@kinepix/react` guide](packages/react/README.md)**.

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

Every option is in [`API.md`](API.md#options-of-the-grid).

## Which One Should I Use?

- **`PixelGrid`** (React) / **`PixelGridEffect`**: pixels stay in a grid and react to the pointer. Light, several per page. For cards and backgrounds.
- **`PixelField`** (`@kinepix/gpu`): pixels travel in 3D between text, images and solids. WebGL2, one main scene per page, needs a fallback. For heroes and scroll stories.

See the [comparison](packages/gpu/README.md#pixelfield-or-pixelgrideffect).

## Package Split

- `@kinepix/core`: engine lifecycle, loop, scene, renderers, input.
- `@kinepix/effects`: `PixelGridEffect`, masks, influences, timeline runtime.
- `@kinepix/react`: the `PixelGrid` component and the `usePixelGrid` hook. Uses the other three.
- `@kinepix/gpu`: WebGL2 pixel field, with React in `@kinepix/gpu/react`, and the WebGL2 drawing of the grid. Does not depend on the others.

## Documentation Map

- `@kinepix/react` guide: `packages/react/README.md`. Longer, in Spanish, from simple to advanced: `Docs/REACT.md`
- `@kinepix/gpu` guide (shapes, scroll, React, performance, accessibility): `packages/gpu/README.md`
- Without React, and every option of the grid: `API.md`
- Migration notes: `MIGRATION.md`
- Release notes: `CHANGELOG.md`
- Benchmarks: `BENCHMARKS.md`
- Contributing: `CONTRIBUTING.md`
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
- `npm run typecheck`: TypeScript, also with the types of React 18, plus the examples and the options of these guides.
- `npm run build`: build aggregate package.
- `npm run build:packages`: build the four packages.
- `npm run build:all`: build packages + aggregate.
- `npm run verify`: lint + tests + build + typecheck.
- `npm run test:drawers`: compare the grid drawn with Canvas 2D and WebGL2, in Chrome.
- `npm run bench:chrome`: measure the grid in Chrome. See `BENCHMARKS.md`.
- `npm run release:check`: full pre-release verification.

## Runtime Notes

- Fixed timestep loop with tunable runtime profile.
- `PixelGridEffect.setDrawer(createGridDrawer())` draws with WebGL2 (`@kinepix/gpu`), and falls back to Canvas 2D by itself.
- `PixelGridEffect` supports `resize(width, height)` and `setOptions(config)`, both without restarting.

## Project Status

Ready to try, not published yet. Tested in Chrome, Firefox and WebKit. Safari and real phones are still to be tried.

## License

MIT
