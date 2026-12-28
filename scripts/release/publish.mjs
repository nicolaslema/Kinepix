// Publishes the five packages in order. Skips the versions that are already on npm, so it can be
// run again if one fails halfway.
//   node scripts/release/publish.mjs --tag next --dry-run
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

// Each package goes after the ones it depends on
const packages = ["core", "effects", "gpu", "kinepix", "react"].map((name) => JSON.parse(readFileSync(`packages/${name}/package.json`, "utf8")));
const { values } = parseArgs({ options: { tag: { type: "string" }, "dry-run": { type: "boolean", default: false } } });
const { tag, "dry-run": dryRun } = values;
const { version } = packages[0];
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

const problems = [];
if (tag !== "latest" && tag !== "next") problems.push("say the tag: --tag next or --tag latest");
if (tag === "latest" && version.includes("-")) problems.push(`${version} is a pre-release: it cannot go to latest`);
for (const { name, version: own, dependencies = {} } of packages) {
  if (own !== version) problems.push(`${name} is ${own}, and the others are ${version}`);
  for (const [dependency, range] of Object.entries(dependencies)) {
    if (packages.some((other) => other.name === dependency) && range !== `^${version}`) problems.push(`${name} needs ${dependency} ${range}, not ^${version}`);
  }
}
if (!readFileSync("CHANGELOG.md", "utf8").includes(`## [${version}]`)) problems.push(`CHANGELOG.md has no section for ${version}`);
if (!dryRun) {
  if (git("rev-parse", "--abbrev-ref", "HEAD") !== "main") problems.push("publish from main");
  if (git("status", "--porcelain")) problems.push("there are changes without a commit");
}
if (problems.length) {
  for (const problem of problems) console.error(`release-publish: ${problem}`);
  process.exit(1);
}

async function isPublished(name) {
  const response = await fetch(`https://registry.npmjs.org/${name.replace("/", "%2f")}/${version}`);
  if (response.ok) return true;
  if (response.status === 404) return false;
  throw new Error(`npm answered ${response.status} for ${name}`);
}

for (const { name } of packages) {
  if (await isPublished(name)) {
    console.log(`release-publish: ${name}@${version} is already on npm`);
    continue;
  }
  console.log(`\nrelease-publish: ${name}@${version} (${tag})${dryRun ? ", dry run" : ""}`);
  const args = ["publish", "-w", name, "--access", "public", "--tag", tag, ...(dryRun ? ["--dry-run"] : [])];
  // On Windows npm is a .cmd, which only runs through a shell. No argument comes from outside
  const { status } = spawnSync("npm", args, { stdio: "inherit", shell: process.platform === "win32" });
  if (status !== 0) {
    console.error(`release-publish: ${name} failed. Once fixed, run it again: it goes on from here.`);
    process.exit(1);
  }
}
console.log(`\nrelease-publish: OK (${version}${dryRun ? ", nothing was published" : ""})`);
