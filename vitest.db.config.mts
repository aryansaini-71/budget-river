import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Database integration tests (RLS, RPCs) against the hosted Supabase dev
// project — no Docker (DECISIONS 2026-12-03). Run with `pnpm test:db`.
// Needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and
// SUPABASE_SECRET_KEY in .env.local. Creates throwaway users and deletes them.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    // "server-only" throws outside Next.js; server modules are tested here directly.
    alias: { "server-only": fileURLToPath(new URL("./tests/db/server-only-stub.ts", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
