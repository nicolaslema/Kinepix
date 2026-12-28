# Contributing

Thanks for helping. Issues and pull requests are welcome in English or Spanish.

## Start

```bash
npm install
npm run dev      # playground, to try every option of both engines
npm run test     # tests, while you edit
```

Node 20 or later. The checks in the browser use the Chrome you have installed; set `CHROME_PATH` if it is not found.

## Before a pull request

1. Branch from `develop`.
2. For a bug, add a test that fails without your fix.
3. Run `npm run verify`: lint, tests, build and types.
4. If you changed something that is drawn, run `npm run test:playground` and `npm run test:drawers`. For `@kinepix/gpu`, also `npm run test:gpu` and `npm run parity`.
5. If you changed what a user sees or writes, add it to `CHANGELOG.md`. If existing code can behave differently, explain it in `MIGRATION.md`.

## Where things are

- `packages/core`: engine, loop, scene and renderer.
- `packages/effects`: the grid. Everything in `internal/` is private.
- `packages/gpu`: the WebGL2 field, and the WebGL2 drawing of the grid.
- `packages/kinepix`: `createPixelGrid`, the grid ready for a page.
- `packages/react`: the `PixelGrid` component, a thin layer over it.
- `playground`: its controls come from a schema, so a new option needs one line there. A test tells you if it is missing.

After changing an option of the grid, run `node scripts/options-reference.mjs` to update the table of `API.md`.

## Performance

These packages draw on every frame. Avoid creating objects per cell, and measure with `npm run bench:chrome` before and after a change in the update or the drawing. See `BENCHMARKS.md`.
