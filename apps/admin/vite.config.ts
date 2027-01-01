import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Same-origin in development: the browser talks to this server and it forwards
// `/api` to the API, which sees the panel's own origin (`http://localhost:4002`).
const proxy = {
  "/api": {
    target: process.env.VITE_API_PROXY_TARGET || "http://localhost:4444",
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@kacto/shared-types": fileURLToPath(
        new URL("../../packages/shared-types/src/index.ts", import.meta.url),
      ),
    },
    dedupe: ["react", "react-dom", "@chakra-ui/react", "@emotion/react"],
  },
  build: {
    target: "es2020",
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-dom/client", "react-router-dom"],
          chakra: ["@chakra-ui/react", "@emotion/react"],
        },
      },
    },
  },
  server: { port: 4002, strictPort: true, proxy },
  preview: { port: 4002, strictPort: true, proxy },
  test: {
    globals: true,
    environment: "jsdom",
    // Node 26 ships its own `localStorage` global (undefined without
    // `--localstorage-file`), which shadows jsdom's. Turn it off in the workers.
    pool: "forks",
    poolOptions: { forks: { execArgv: ["--no-experimental-webstorage"] } },
    css: false,
    setupFiles: ["./src/test/setup.ts"],
  },
});
