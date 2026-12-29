import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "test/unit/**/*.test.ts"],
    env: { NODE_ENV: "test", SNAPDEFT_DEV_AUTH: "1", SUPER_ADMIN_EMAILS: "owner@example.com" },
  },
});
