import { execFileSync } from "node:child_process";

function projectContainers() {
  const ids = execFileSync(
    "docker",
    ["ps", "--quiet", "--filter", "label=com.supabase.cli.project=connect2"],
    { encoding: "utf8" },
  );
  return ids.trim().split("\n").filter(Boolean);
}

const stack = {
  running() {
    // Include partial stacks. A failed health check doesn't imply we own the services.
    return projectContainers().length > 0;
  },
  start() {
    console.log("Starting local Connect2 services…");
    // The CLI's start summary contains administrative keys.
    execFileSync("pnpm", ["auth:start"], { stdio: ["ignore", "ignore", "inherit"] });
  },
  disableRestart() {
    // If Docker quits before finally runs, these services must not return at next boot.
    const ids = projectContainers();
    if (!ids.length) throw new Error("No running Connect2 services after Supabase startup.");
    execFileSync("docker", ["update", "--restart=no", ...ids]);
  },
  stop() {
    console.log("Stopping local Connect2 services…");
    execFileSync("pnpm", ["auth:stop"], { stdio: "inherit" });
  },
};

export async function withLocalStack(run, services = stack) {
  if (services.running()) return run();
  try {
    services.start();
    services.disableRestart();
    return await run();
  } finally {
    services.stop();
  }
}
