import { execFileSync, spawnSync } from "node:child_process";

// Only publishable settings reach Next.js and FastAPI.
const status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }));
const url = "http://127.0.0.1:55321";
if (status.API_URL !== url || !status.PUBLISHABLE_KEY) {
  throw new Error("Start the local Connect2 stack with pnpm auth:start.");
}
const testing = process.argv[2] === "test";
const args = testing
  ? ["exec", "playwright", "test", "auth.spec.ts"]
  : ["--filter", "connect2", "run", "--parallel", "/^dev:(api|web)$/"];
const result = spawnSync("pnpm", args, {
  stdio: "inherit",
  env: {
    ...process.env,
    CONNECT2_AUTH_TEST: testing ? "1" : "",
    SUPABASE_URL: url,
    SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
    NEXT_PUBLIC_API_URL: "http://localhost:8000",
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
  },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
