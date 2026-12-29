import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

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
          react: ["react", "react-dom", "react-dom/client"],
          chakra: ["@chakra-ui/react", "@emotion/react"],
          phone: ["libphonenumber-js/min"],
        },
      },
    },
  },
  server: { port: 4001, strictPort: true, proxy },
  preview: { proxy },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
});
