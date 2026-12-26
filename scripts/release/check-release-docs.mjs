// The version to publish needs its section in CHANGELOG.md. Until the release, [Unreleased] is enough.
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("packages/core/package.json", "utf8"));
const changelog = readFileSync("CHANGELOG.md", "utf8");
const sections = [...changelog.matchAll(/^## \[(.+?)\]/gm)].map((match) => match[1]);

if (sections.includes(version)) console.log(`release-docs-check: OK (${version})`);
else if (sections.includes("Unreleased")) console.log(`release-docs-check: OK (${version} is not released yet)`);
else {
  console.error(`release-docs-check: CHANGELOG.md has no section for ${version}`);
  process.exitCode = 1;
}
