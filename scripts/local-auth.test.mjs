import assert from "node:assert/strict";
import { test } from "node:test";
import { withLocalStack } from "./auth-stack.mjs";

function fixture(running = false) {
  const calls = [];
  const stack = {
    running: () => running,
    start: () => calls.push("start"),
    disableRestart: () => calls.push("disable restart"),
    stop: () => calls.push("stop"),
  };
  return { calls, stack };
}

test("a short-lived auth session releases its services on exit", async () => {
  const { calls, stack } = fixture();
  await withLocalStack(async () => {
    await Promise.resolve();
    calls.push("run");
  }, stack);
  assert.deepEqual(calls, ["start", "disable restart", "run", "stop"]);
});

test("a failed session still releases the services it started", async () => {
  const { calls, stack } = fixture();
  await assert.rejects(
    withLocalStack(async () => {
      throw new Error("failed");
    }, stack),
    /failed/,
  );
  assert.deepEqual(calls, ["start", "disable restart", "stop"]);
});

test("an existing stack stays running after the session", async () => {
  const { calls, stack } = fixture(true);
  await withLocalStack(() => calls.push("run"), stack);
  assert.deepEqual(calls, ["run"]);
});
