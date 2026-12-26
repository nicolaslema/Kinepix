import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@kinepix/core": resolve(__dirname, "packages/core/src/index.ts"),
      "@kinepix/effects": resolve(__dirname, "packages/effects/src/index.ts"),
      "@kinepix/gpu/react": resolve(__dirname, "packages/gpu/src/react/index.ts"),
      "@kinepix/gpu": resolve(__dirname, "packages/gpu/src/index.ts"),
      "@kinepix/react": resolve(__dirname, "packages/react/src/index.ts")
    }
  },
  build: {
    lib: {
      entry: resolve(__dirname, "src/index.ts"),
      name: "Kinepix",
      fileName: "kinepix"
    },
    rollupOptions: {
      external: []
    }
  },
  test: {
    environment: "jsdom",
    globals: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      reportsDirectory: "./coverage",
      // A little below what there is, so that it only fails when tests are really missing
      thresholds: { statements: 86, branches: 82, functions: 87, lines: 88 },
      include: ["packages/*/src/**/*.{ts,tsx}"],
      exclude: [
        "**/*.test.{ts,tsx}",
        "packages/*/src/index.ts",
        "**/internal/test-utils/**"
      ]
    }
  }
});
