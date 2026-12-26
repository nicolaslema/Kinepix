# Release Checklist

Use this checklist for every public release.

## 1. Preflight

- [ ] `npm whoami` returns the expected npm account.
- [ ] Branch is up to date and clean (`git status` with no pending changes).
- [ ] Version is set correctly in:
  - [ ] `packages/core/package.json`
  - [ ] `packages/effects/package.json`
  - [ ] `packages/gpu/package.json`
  - [ ] `packages/react/package.json`
  - [ ] `packages/kinepix/package.json`

## 2. Release Docs

- [ ] Run `npm run release:docs:prepare` (or `npm run release:docs:prepare -- <version>`).
- [ ] Update generated placeholders in:
  - [ ] `CHANGELOG.md`
  - [ ] `MIGRATION.md`
- [ ] Validate docs include release version: `npm run release:docs:check`.

## 3. Quality + Artifacts

- [ ] Run `npm run release:check`.
- [ ] Confirm all validations pass:
  - [ ] tests (`test` / `test:ci` / `test:visual`)
  - [ ] build of every package
  - [ ] typecheck
  - [ ] pack dry-run
  - [ ] generated tarballs verification (`release:pack:verify`)
  - [ ] consumer smoke install/import (`smoke:consumer`)
- [ ] Run the checks in Chrome: `npm run parity -- --interaction`, `npm run test:gpu`, `npm run test:drawers`, `npm run test:playground` and `npm run smoke:next`.
- [ ] `PixelGrid` and `PixelField` tried on real devices: integrated GPU, Android, iPhone, Firefox and Safari.

## 4. Publish Order

- [ ] `npm publish -w @kinepix/core --access public`
- [ ] `npm publish -w @kinepix/effects --access public`
- [ ] `npm publish -w @kinepix/gpu --access public`
- [ ] `npm publish -w @kinepix/react --access public`
- [ ] `npm publish -w kinepix --access public`

Pre-release channel (`next`):

- [ ] `npm publish -w @kinepix/core --tag next --access public`
- [ ] `npm publish -w @kinepix/effects --tag next --access public`
- [ ] `npm publish -w @kinepix/gpu --tag next --access public`
- [ ] `npm publish -w @kinepix/react --tag next --access public`
- [ ] `npm publish -w kinepix --tag next --access public`

## 5. Post-release

- [ ] Validate package pages and versions on npm.
- [ ] Run one external React smoke install test.
- [ ] Create release notes tag in GitHub.
