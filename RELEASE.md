# Release Workflow

This document defines the publish order and release checks for the Kinepix monorepo.

## 0. Prerequisites

- Confirm repository metadata is correct:
- `packages/core/package.json`
- `packages/effects/package.json`
- `packages/gpu/package.json`
- `packages/react/package.json`
- `packages/kinepix/package.json`
- Be authenticated in npm:
  - `npm whoami`
- Ensure clean git state on your release branch.

## 1. Validate before publish

Run from repo root:

```bash
npm run release:check
```

This executes:
- tests
- build of every package
- typecheck
- `"use client"` and package size checks
- release docs version check (`CHANGELOG.md`, `MIGRATION.md`)
- dry-run pack for:
  - `kinepix`
  - `@kinepix/core`
  - `@kinepix/effects`
  - `@kinepix/gpu`
  - `@kinepix/react`
- generated tarball verification (`npm pack` artifacts exist and are non-empty)
- consumer smoke test from local tarballs (real install + import check)

The GPU engine also needs Chrome (`CHROME_PATH` if it is not found):

```bash
npm run parity -- --interaccion
npm run test:gpu
npm run test:drawers
npm run test:playground
npm run smoke:next
```

## 1.1 Optional docs scaffold automation

Before finalizing release notes, you can scaffold docs entries automatically:

```bash
npm run release:docs:prepare
```

Or for a specific target version:

```bash
npm run release:docs:prepare -- 1.0.13
```

This inserts templates (only if missing) in:
- `CHANGELOG.md`
- `MIGRATION.md`

## 2. Publish order

Publish strictly in this order:

1. `@kinepix/core`
2. `@kinepix/effects`
3. `@kinepix/gpu`
4. `@kinepix/react`
5. `kinepix` (aggregate compatibility package)

Reason:
- `effects` depends on `core`.
- `gpu` does not depend on the others; it goes here so that every release uses the same order.
- `react` depends on `core`, `effects` and `gpu`.
- aggregate package should be published last to avoid broken install windows.

## 3. Versioning strategy

- Stable releases -> `latest` tag.
- Pre-releases -> `next` tag.
- Every package has the same version. `npm run check:packages` fails otherwise.
- Below 1.0, a `minor` can break the API and a `patch` cannot.
- From 1.0 on, use semver:
  - `patch`: fixes, no API breaks
  - `minor`: additive features
  - `major`: breaking API changes

## 4. Publish commands (example)

```bash
npm publish -w @kinepix/core --access public
npm publish -w @kinepix/effects --access public
npm publish -w @kinepix/gpu --access public
npm publish -w @kinepix/react --access public
npm publish -w kinepix --access public
```

For pre-release channel:

```bash
npm publish -w @kinepix/core --tag next --access public
npm publish -w @kinepix/effects --tag next --access public
npm publish -w @kinepix/gpu --tag next --access public
npm publish -w @kinepix/react --tag next --access public
npm publish -w kinepix --tag next --access public
```

## 5. Post-release checklist

- Verify package pages in npm.
- Smoke test installation in a clean React project.
- Update `CHANGELOG.md`.
- Update `MIGRATION.md` if API changed.

For an actionable runbook, use: `RELEASE_CHECKLIST.md`.
