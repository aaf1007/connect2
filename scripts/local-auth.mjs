import { execFileSync, spawn } from "node:child_process";

import { once } from "node:events";
import { withLocalStack } from "./auth-stack.mjs";

let interrupted = false;
let child;
function shutdown(signal) {
  interrupted = true;
  if (child?.pid && child.exitCode === null) {
    if (process.platform === "win32") child.kill(signal);
    else process.kill(-child.pid, signal);
  }
  process.exitCode = signal === "SIGINT" ? 130 : 143;
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await withLocalStack(async () => {
  if (interrupted) return;
  // Only publishable settings reach Next.js and FastAPI.
  const status = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
  );
  const url = "http://127.0.0.1:55321";
  if (status.API_URL !== url || !status.PUBLISHABLE_KEY) {
    throw new Error("Start the local Connect2 stack with pnpm auth:start.");
  }
  const testing = process.argv[2] === "test";
  const args = testing
    ? ["exec", "playwright", "test", "--workers=1", "auth.spec.ts", "profile.spec.ts"]
    : ["--filter", "connect2", "run", "--parallel", "/^dev:(api|web)$/"];
  child = spawn("pnpm", args, {
    detached: process.platform !== "win32",
    stdio: "inherit",
    env: {
      ...process.env,
      CONNECT2_LOCAL_DB: "1",
      CONNECT2_AUTH_TEST: testing ? "1" : "",
      SUPABASE_URL: url,
      SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
      NEXT_PUBLIC_API_URL: "http://localhost:8000",
      NEXT_PUBLIC_SUPABASE_URL: url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
    },
  });
  const [code] = await once(child, "exit");
  child = undefined;
  if (!interrupted) process.exitCode = code ?? 1;
});
