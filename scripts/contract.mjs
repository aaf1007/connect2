import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import openapiTS, { astToString } from "openapi-typescript";

const schema = execFileSync(
  "uv",
  [
    "run",
    "--directory",
    "apps/api",
    "--locked",
    "python",
    "-c",
    "import json; from main import app; print(json.dumps(app.openapi()))",
  ],
  { encoding: "utf8" },
);
const definitions = astToString(await openapiTS(JSON.parse(schema)));
const path = "packages/api-client/schema.ts";

if (process.argv.includes("--write")) {
  writeFileSync(path, definitions);
} else if (!existsSync(path) || readFileSync(path, "utf8") !== definitions) {
  console.error("API types are missing or stale. Run pnpm contract:generate.");
  process.exitCode = 1;
}
