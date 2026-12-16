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

export type Account = paths["/me"]["get"]["responses"][200]["content"]["application/json"];

export async function getAccount(
  baseUrl: string,
  token: string,
  signal: AbortSignal,
): Promise<Account | null> {
  const response = await fetch(new URL("/me", baseUrl), {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (response.status === 401) return null;
  if (response.status !== 200) throw new Error("Verification unavailable");
  const body: unknown = await response.json();
  if (
    typeof body !== "object" ||
    !body ||
    !("id" in body) ||
    typeof body.id !== "string" ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.id) ||
    !("email" in body) ||
    typeof body.email !== "string" ||
    !body.email.includes("@")
  ) {
    throw new Error("Invalid account");
  }
  return { id: body.id, email: body.email };
}

export { profileClient, ProfileError, type Draft, type Fact } from "./profile";
export {
  importClient,
  ImportError,
  type Candidate,
  type Confirmation,
  type Preview,
  type Selection,
} from "./imports";
