// Fails when the entry of a package grows past its limit. Run after building the packages.
// If a change needs more, raise the limit in the same commit, so that it is a decision.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

// KB, gzip, as published (not minified). Dependencies between packages are not included.
const limits = {
  "core/dist/index.mjs": 6,
  "effects/dist/index.mjs": 45,
  "gpu/dist/index.mjs": 18,
  "gpu/dist/react.mjs": 3,
  "kinepix/dist/index.mjs": 8,
  "react/dist/index.mjs": 2
};

for (const [file, limit] of Object.entries(limits)) {
  const size = gzipSync(readFileSync(`packages/${file}`), { level: 9 }).length / 1000;
  const ok = size <= limit;
  if (!ok) process.exitCode = 1;
  console.log(`${ok ? "OK  " : "FAIL"} @kinepix/${file.replace("/dist", "")}: ${size.toFixed(1)} KB of ${limit} KB (gzip)`);
}
