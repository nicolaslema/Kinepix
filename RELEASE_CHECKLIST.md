# Release Checklist

The details of each step are in `RELEASE.md`.

## 1. Prepare

- [ ] `npm run release:version -- <version>`
- [ ] `CHANGELOG.md` and `MIGRATION.md` have the version, with its date and without `TBD`.
- [ ] `npm run release:check`
- [ ] `PixelGrid` and `PixelField` tried on real devices: integrated GPU, Android, iPhone, Firefox and Safari.

## 2. Take it to `main`

- [ ] Merged and pushed.
- [ ] CI passed on `main` (it includes the checks in Chrome, Firefox and WebKit).

## 3. Publish

- [ ] Actions → Release, on `main`, with **Only rehearse** on.
- [ ] The same with it off.

The first version is published by hand, and needs its own steps: see `RELEASE.md`.

## 4. After

- [ ] The five packages show the version in npm, and the links of their READMEs work.
- [ ] A new project installs `@kinepix/react@next` and shows a grid, without warnings.
- [ ] The tag and the release are in GitHub.
- [ ] If it went to `next` and works, move it to `latest`.
