import { guideUsage } from "./config/guideUsage";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { aliases, dedupe } from "./aliases";

/**
 * Vitest config for web unit/component tests. Kept separate from `vite.config.ts`
 * so the dev/build pipeline doesn't pull in jsdom and the TS lint rules for
 * test files don't leak into production code.
 *
 * Tests live alongside source as `*.spec.ts` / `*.spec.tsx`.
 */
let cssWarnings = 0;
export default defineConfig({
  plugins: [react(), guideUsage()],
  // Mirror vite.config.ts so __APP_VERSION__ exists under test (see appVersion.ts).
  define: {
    __APP_VERSION__: JSON.stringify("test"),
  },
  test: {
    environment: "jsdom",
    // jsdom emits the full Chakra layer for every mount. Keep the first
    // sample and count repetitions without swallowing other CSS diagnostics.
    onConsoleLog(message, type) {
      if (type === "stderr" && message.includes("Could not parse CSS stylesheet") && message.includes("@layer")) {
        cssWarnings++;
        if (cssWarnings % 500 === 0) process.stderr.write("jsdom @layer warnings: " + cssWarnings + "\n");
        if (cssWarnings > 1) return false;
      }
    },
    // Node 26 ships its own `localStorage` global (undefined without
    // `--localstorage-file`), which shadows jsdom's. Turn it off in the workers.
    pool: "forks",
    poolOptions: { forks: { execArgv: ["--no-experimental-webstorage"] } },
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    include: ["src/**/*.spec.{ts,tsx}"],
    // Exclude e2e — Playwright owns those and they live in apps/web/e2e/.
    exclude: ["e2e/**", "node_modules/**", "dist/**"],
  },
  resolve: {
    alias: aliases,
    dedupe,
  },
});
