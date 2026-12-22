// Fails when an entry of @kinepix/gpu grows past its limit. Run after building the package.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const limits = { "index.mjs": 15, "react.mjs": 3 }; // KB, gzip, as published (not minified)

for (const [file, limit] of Object.entries(limits)) {
  const size = gzipSync(readFileSync(`packages/gpu/dist/${file}`), { level: 9 }).length / 1000;
  const ok = size <= limit;
  if (!ok) process.exitCode = 1;
  console.log(`${ok ? "OK  " : "FAIL"} @kinepix/gpu ${file}: ${size.toFixed(1)} KB of ${limit} KB (gzip)`);
}
