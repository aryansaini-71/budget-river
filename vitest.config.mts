import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Unit tests. The money engine runs in plain Node (fast, no browser).
// A React component test can opt into a fake browser by adding
// `// @vitest-environment jsdom` at the top of its file.
export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true }, // understand the "@/..." import alias
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["node_modules", "e2e"],
  },
});
