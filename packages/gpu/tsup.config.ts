import { defineConfig, type Options } from "tsup";

const shared: Options = {
  format: ["esm", "cjs"],
  dts: true,
  splitting: false,
  sourcemap: true,
  minify: false
};

export default defineConfig([
  { ...shared, entry: { index: "src/index.ts" } },
  {
    ...shared,
    entry: { react: "src/react/index.ts" },
    // The engine stays in its own entry, so that both entries share a single copy of it
    external: ["react", "@kinepix/gpu"],
    // Required by Next.js App Router. Checked by scripts/check-use-client-directive.mjs
    banner: { js: '"use client";' }
  }
]);
