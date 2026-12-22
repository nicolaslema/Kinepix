import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execSync } from "node:child_process";

const repoRoot = resolve(process.cwd());
const smokeRoot = mkdtempSync(join(tmpdir(), "kinepix-smoke-"));
const packsDir = join(smokeRoot, "packs");
const appDir = join(smokeRoot, "consumer-app");

mkdirSync(packsDir, { recursive: true });
mkdirSync(appDir, { recursive: true });

function run(command, cwd = repoRoot) {
  execSync(command, {
    cwd,
    stdio: "inherit"
  });
}

function findPack(prefix) {
  const files = readdirSync(packsDir);
  const match = files.find((file) => file.startsWith(prefix) && file.endsWith(".tgz"));
  if (!match) {
    throw new Error(`Missing tarball for ${prefix}`);
  }
  return join(packsDir, match);
}

try {
  run(`npm pack --pack-destination "${packsDir}"`);
  run(`npm pack --pack-destination "${packsDir}" -w @kinepix/core`);
  run(`npm pack --pack-destination "${packsDir}" -w @kinepix/effects`);
  run(`npm pack --pack-destination "${packsDir}" -w @kinepix/gpu`);
  run(`npm pack --pack-destination "${packsDir}" -w @kinepix/react`);

  const aggregateTgz = findPack("kinepix-");
  const coreTgz = findPack("kinepix-core-");
  const effectsTgz = findPack("kinepix-effects-");
  const gpuTgz = findPack("kinepix-gpu-");
  const reactTgz = findPack("kinepix-react-");

  writeFileSync(
    join(appDir, "package.json"),
    JSON.stringify(
      {
        name: "kinepix-smoke-consumer",
        private: true,
        type: "module"
      },
      null,
      2
    )
  );

  writeFileSync(
    join(appDir, "smoke.mjs"),
    [
      'import { createRequire } from "node:module";',
      'import { Engine as CoreEngine } from "@kinepix/core";',
      'import { PixelGridEffect as EffectsGrid } from "@kinepix/effects";',
      'import { PixelGridCanvas, PixelCanvas, PixelCard, usePixelGridEffect } from "@kinepix/react";',
      'import { createPixelField } from "@kinepix/gpu";',
      'import { PixelField, useScrollProgress } from "@kinepix/gpu/react";',
      'import { Engine as AggregateEngine, PixelGridEffect as AggregateGrid } from "kinepix";',
      "",
      "const require = createRequire(import.meta.url);",
      'const cjsCore = require("@kinepix/core");',
      'const cjsEffects = require("@kinepix/effects");',
      'const cjsAggregate = require("kinepix");',
      "",
      "if (typeof createPixelField !== 'function') throw new Error('Missing createPixelField export');",
      "if (PixelField == null || typeof useScrollProgress !== 'function') throw new Error('Missing @kinepix/gpu/react exports');",
      "if (typeof require('@kinepix/gpu').createPixelField !== 'function') throw new Error('Missing CJS createPixelField export');",
      "if (require('@kinepix/gpu/react').PixelField == null) throw new Error('Missing CJS @kinepix/gpu/react exports');",
      "if (typeof CoreEngine !== 'function') throw new Error('Missing CoreEngine export');",
      "if (typeof EffectsGrid !== 'function') throw new Error('Missing EffectsGrid export');",
      "if (typeof AggregateEngine !== 'function') throw new Error('Missing aggregate CoreEngine export');",
      "if (typeof AggregateGrid !== 'function') throw new Error('Missing aggregate EffectsGrid export');",
      "if (AggregateEngine !== CoreEngine) throw new Error('ESM boundary mismatch: kinepix Engine differs from @kinepix/core');",
      "if (AggregateGrid !== EffectsGrid) throw new Error('ESM boundary mismatch: kinepix PixelGridEffect differs from @kinepix/effects');",
      "if (cjsAggregate.Engine !== cjsCore.Engine) throw new Error('CJS boundary mismatch: kinepix Engine differs from @kinepix/core');",
      "if (cjsAggregate.PixelGridEffect !== cjsEffects.PixelGridEffect) throw new Error('CJS boundary mismatch: kinepix PixelGridEffect differs from @kinepix/effects');",
      // forwardRef-wrapped components (item 5.15) are objects (`$$typeof: Symbol(react.forward_ref)`),
      // not functions -- check for a rendered element type instead of `typeof === 'function'`.
      "if (PixelGridCanvas == null) throw new Error('Missing React PixelGridCanvas export');",
      "if (PixelCanvas == null) throw new Error('Missing React PixelCanvas export');",
      "if (PixelCard == null) throw new Error('Missing React PixelCard export');",
      "if (typeof usePixelGridEffect !== 'function') throw new Error('Missing React usePixelGridEffect export');",
      "console.log('Smoke consumer import + package-boundary check passed');"
    ].join("\n")
  );

  run(
    [
      "npm install --no-package-lock --ignore-scripts",
      "react react-dom",
      `"${coreTgz}"`,
      `"${effectsTgz}"`,
      `"${gpuTgz}"`,
      `"${reactTgz}"`,
      `"${aggregateTgz}"`
    ].join(" "),
    appDir
  );

  run("node smoke.mjs", appDir);
} finally {
  rmSync(smokeRoot, { recursive: true, force: true });
}
