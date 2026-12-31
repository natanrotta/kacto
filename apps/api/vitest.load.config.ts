import { defineConfig } from "vitest/config";
import config from "./vitest.config";
export default defineConfig({
  ...config,
  test: {
    ...config.test,
    include: [
      process.env.P3_DRIVER === "recovery"
        ? "load/recovery.load.ts"
        : "load/crm.load.ts",
    ],
    fileParallelism: false,
  },
});
