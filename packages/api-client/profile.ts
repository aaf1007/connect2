import type { paths } from "./schema";

type Collection = paths["/profile/facts"];
export type Fact = Collection["get"]["responses"][200]["content"]["application/json"][number];
export type Draft = Collection["post"]["requestBody"]["content"]["application/json"];

export class ProfileError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function uuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}
export function validPage(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10;
}
function valid(value: unknown): value is Fact {
  if (
    !record(value) ||
    !uuid(value.id) ||
    !(value.source_kind === "manual"
      ? value.source_page == null
      : value.source_kind === "resume" && validPage(value.source_page)) ||
    (value.source_note !== null && typeof value.source_note !== "string") ||
    typeof value.version !== "number" ||
    !Number.isSafeInteger(value.version) ||
    value.version < 1 ||
    !record(value.details)
  )
    return false;
  const d = value.details;
  const text = (v: unknown) => typeof v === "string" && v.trim() !== "";
  switch (value.kind) {
    case "skill":
      return text(d.name);
    case "achievement":
      return uuid(value.role_id) && text(d.statement);
    case "role":
    case "education":
      return (
        typeof d.current === "boolean" &&
        [d.start, d.end].every((month) => month == null || typeof month === "string") &&
        (value.kind === "role"
          ? text(d.title) && text(d.employer)
          : text(d.program) && text(d.institution))
      );
    default:
      return false;
  }
}

export function profileClient(base: string, token: string, signal: AbortSignal) {
  async function request(
    method: string,
    status: number,
    id?: string,
    version?: number,
    body?: unknown,
  ): Promise<unknown> {
    const url = new URL(`/profile/facts${id ? `/${encodeURIComponent(id)}` : ""}`, base);
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (version !== undefined) headers.set("If-Match", `"${version}"`);
    if (body) headers.set("Content-Type", "application/json");
    const res = await fetch(url, {
      method,
      headers,
      body: JSON.stringify(body),
      signal,
      cache: "no-store",
      redirect: "error",
    });
    if (res.status !== status) {
      const error: unknown = await res.json().catch(() => null);
      if (res.status === 422 && record(error) && typeof error.detail === "string") {
        throw new ProfileError(
          res.status,
          error.detail,
          typeof error.field === "string" ? error.field : undefined,
        );
      }
      throw new ProfileError(res.status, "Profile request failed");
    }
    return status === 204 ? undefined : res.json();
  }
  return {
    async list(): Promise<Fact[]> {
      const result = await request("GET", 200);
      if (!Array.isArray(result) || !result.every(valid)) throw new Error("Invalid profile");
      return result;
    },
    async save(draft: Draft, version?: number): Promise<Fact> {
      const result =
        version === undefined
          ? await request("POST", 201, undefined, undefined, draft)
          : await request("PUT", 200, draft.id, version, {
              kind: draft.kind,
              details: draft.details,
              source_note: draft.source_note,
            });
      if (!valid(result) || result.id !== draft.id || result.kind !== draft.kind)
        throw new Error("Invalid entry");
      return result;
    },
    async remove(entry: Fact): Promise<void> {
      await request("DELETE", 204, entry.id, entry.version);
    },
  };
}
