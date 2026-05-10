import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/__tests__/setup.ts",
    env: {
      DATABASE_URL: "file:/home/ubuntu/roadtennis/prisma/test.db",
    },
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      include: ["src/app/page.tsx", "src/backend/rankings/**/*.ts"],
    },
  },
});
