# Release

The five packages always share one version and are published together, in this order: `@kinepix/core`, `@kinepix/effects`, `@kinepix/gpu`, `kinepix`, `@kinepix/react`. Each one goes after the ones it depends on. The runbook is `RELEASE_CHECKLIST.md`.

## Versions and tags

- Below 1.0, a `minor` can break the API and a `patch` cannot. From 1.0 on, semver.
- `next` is for trying a version first, and `latest` is what `npm install` gives. A pre-release (`0.2.0-beta.1`) can only go to `next`.
- npm also gives `latest` to the first version of a package, whatever its tag.

To move a version that is already published from `next` to `latest`, run this for each package:

```bash
npm dist-tag add @kinepix/core@0.1.1 latest
```

## Prepare a version

```bash
npm run release:version -- 0.1.1   # the five packages, and what they need from each other
npm run release:docs:prepare       # templates in CHANGELOG.md and MIGRATION.md, to fill in
npm run release:check              # everything CI checks without a browser
```

Commit it and take it to `main`. CI has to pass there: the release does not start otherwise.

## Publish from GitHub

**Actions → Release → Run workflow**, on `main`. Choose the tag, and leave **Only rehearse** on the first time: it does everything except publishing. Then run it again with it off.

It publishes with provenance (npm shows the commit each package comes from), and creates the tag and the release in GitHub. If a package fails halfway, run it again: the published ones are skipped.

npm can take some minutes to show a new version. Meanwhile, a new package gives a 404 or shows `0.0.0-stage`: wait, and do not publish again.

The workflow is `.github/workflows/release.yml`, and the work is in `scripts/release/publish.mjs`.

## The first version, by hand

npm sets up the permission of GitHub in the settings of each package, so the packages have to exist first. From a clean `main`, with two-factor authentication on in npm:

```bash
npm login
npm run release:publish -- --tag next --dry-run
npm run release:publish -- --tag next
```

Then run the Release workflow once, with **Only rehearse** off: as everything is already on npm, it only creates the tag and the release in GitHub.

## Give permission to GitHub

Once, in npmjs.com, for **each of the five packages**: Settings → Trusted publishing → GitHub Actions.

| Field | Value |
|---|---|
| Organization or user | `nicolaslema` |
| Repository | `Kinepix` |
| Workflow filename | `release.yml` |
| Environment name | empty |
| Allowed actions | `npm publish` |

**Do it when the next version is ready**: npm drops a new permission that is not used within 2 days. npm does not check the values when saving. The step "npm Trusts This Workflow" of the release does, also when rehearsing, and shows the answer of npm for each package.

After the first release from GitHub, in Settings → Publishing access, choose "Require two-factor authentication and disallow tokens".
