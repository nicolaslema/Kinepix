import { resolve } from "path";
import { defineConfig } from "vite";

const source = (path: string): string => resolve(__dirname, "../packages", path);

/** Runs against the source of the packages: changes in the library show without building. */
export default defineConfig({
  root: __dirname,
  base: "./",
  resolve: {
    alias: {
      "@kinepix/gpu/react": source("gpu/src/react/index.ts"),
      "@kinepix/gpu": source("gpu/src/index.ts"),
      "@kinepix/core": source("core/src/index.ts"),
      "@kinepix/effects": source("effects/src/index.ts"),
      "@kinepix/react": source("react/src/index.ts"),
      kinepix: source("kinepix/src/index.ts")
    }
  },
  build: { outDir: "dist", emptyOutDir: true }
});
