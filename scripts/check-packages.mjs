// Checks each package as it would be published: its files and types, for ESM and CommonJS.
// Run after building.
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { promisify } from "node:util";

const run = promisify(execFile);
const packages = ["core", "effects", "gpu", "react", "kinepix"].map((name) => `packages/${name}`);
const versions = new Set(packages.map((dir) => JSON.parse(readFileSync(`${dir}/package.json`, "utf8")).version));
const tools = {
  publint: (dir) => ["node_modules/publint/src/cli.js", dir, "--strict"],
  // The old resolution of Node 10 does not matter: every package needs Node 18
  attw: (dir) => ["node_modules/@arethetypeswrong/cli/dist/index.js", "--pack", dir, "--profile", "node16"]
};
const license = readFileSync("LICENSE", "utf8");

const problems = versions.size > 1 ? [`every package must have the same version, got ${[...versions].join(", ")}`] : [];
await Promise.all(packages.map(async (dir) => {
  for (const file of ["README.md", "LICENSE"]) if (!existsSync(`${dir}/${file}`)) problems.push(`${dir}: ${file} is missing`);
  if (existsSync(`${dir}/LICENSE`) && readFileSync(`${dir}/LICENSE`, "utf8") !== license) problems.push(`${dir}: LICENSE is not the one of the repository`);
  // One after the other: both pack the same folder
  for (const [name, args] of Object.entries(tools)) {
    try {
      await run(process.execPath, args(dir));
    } catch (error) {
      problems.push(`${dir}: ${name}\n${error.stdout || error.message}`);
    }
  }
}));

for (const problem of problems) console.log(`FAIL  ${problem}`);
if (problems.length) process.exitCode = 1;
else console.log(`check-packages: OK (${packages.length} packages)`);
