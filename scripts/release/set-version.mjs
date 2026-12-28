// Sets one version in the five packages, and in what they need from each other.
//   npm run release:version -- 0.1.1
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2] ?? "";
if (!/^\d+\.\d+\.\d+(-[a-z]+\.\d+)?$/.test(version)) {
  console.error("release-version: say the version, like 0.1.1 or 0.2.0-beta.1");
  process.exit(1);
}

const files = ["core", "effects", "gpu", "kinepix", "react"].map((name) => `packages/${name}/package.json`);
const manifests = files.map((file) => JSON.parse(readFileSync(file, "utf8")));
const names = manifests.map(({ name }) => name);
manifests.forEach((manifest, index) => {
  manifest.version = version;
  for (const name of Object.keys(manifest.dependencies ?? {})) if (names.includes(name)) manifest.dependencies[name] = `^${version}`;
  writeFileSync(files[index], `${JSON.stringify(manifest, null, 2)}\n`);
});
execSync("npm install --package-lock-only --ignore-scripts --no-audit --no-fund", { stdio: "inherit" });
console.log(`release-version: ${version}. Now write its section in CHANGELOG.md.`);
