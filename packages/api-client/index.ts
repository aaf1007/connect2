import type { paths } from "./schema";

type Health = paths["/health"]["get"]["responses"][200]["content"]["application/json"];
const healthy = { status: "ok" } satisfies Health;

export async function checkHealth(baseUrl: string, signal: AbortSignal): Promise<boolean> {
  const response = await fetch(new URL("/health", baseUrl), { signal, cache: "no-store" });
  if (response.status !== 200) return false;
  const body: unknown = await response.json();
  return (
    typeof body === "object" &&
    body !== null &&
    "status" in body &&
    body.status === healthy.status &&
    Object.keys(body).length === 1
  );
}
