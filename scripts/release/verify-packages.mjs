import { mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execSync } from "node:child_process";

const root = resolve(process.cwd());
const outDir = mkdtempSync(join(tmpdir(), "kinepix-pack-verify-"));

function run(command) {
  execSync(command, {
    cwd: root,
    stdio: "inherit"
  });
}

function assertTarball(prefix) {
  const file = readdirSync(outDir).find((name) => (prefix instanceof RegExp ? prefix.test(name) : name.startsWith(prefix)) && name.endsWith(".tgz"));
  if (!file) {
    throw new Error(`Missing tarball with prefix "${prefix}"`);
  }
  const full = join(outDir, file);
  const size = statSync(full).size;
  if (size <= 0) {
    throw new Error(`Tarball "${file}" is empty`);
  }
}

try {
  run(`npm pack --pack-destination "${outDir}" -w kinepix`);
  run(`npm pack --pack-destination "${outDir}" -w @kinepix/core`);
  run(`npm pack --pack-destination "${outDir}" -w @kinepix/effects`);
  run(`npm pack --pack-destination "${outDir}" -w @kinepix/gpu`);
  run(`npm pack --pack-destination "${outDir}" -w @kinepix/react`);

  assertTarball(/^kinepix-\d/);
  assertTarball("kinepix-core-");
  assertTarball("kinepix-effects-");
  assertTarball("kinepix-gpu-");
  assertTarball("kinepix-react-");

  console.log("release-pack-verify: all tarballs generated successfully");
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
