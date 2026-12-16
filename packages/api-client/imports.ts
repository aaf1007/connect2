import type { components } from "./schema";
import { type Draft, record, uuid, validPage } from "./profile";

export type Confirmation = components["schemas"]["Confirmation"];
export type Selection = components["schemas"]["Selection"];
type RawCandidate = components["schemas"]["Candidate"];
export type Candidate = {
  entry: Draft;
  page: number;
  excerpt: string;
  issues: string[];
  duplicateId?: string | null;
  savedVersion?: number | null;
};
export type Preview = Omit<Required<components["schemas"]["Preview"]>, "candidates"> & {
  candidates: Candidate[];
};

export class ImportError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly candidateId?: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

function candidate(raw: RawCandidate): Candidate {
  const { id, kind, page, details, excerpt, issues, role_id, duplicate_id, saved_version } = raw;
  if (
    !uuid(id) ||
    !validPage(page) ||
    typeof excerpt !== "string" ||
    !Array.isArray(issues) ||
    !issues.every((issue) => typeof issue === "string") ||
    !record(details) ||
    (role_id != null && !uuid(role_id)) ||
    (duplicate_id != null && !uuid(duplicate_id)) ||
    (saved_version != null && (!Number.isSafeInteger(saved_version) || saved_version < 1))
  )
    throw Error("Invalid candidate");
  const { start, end, current, title, employer, program, institution, name, statement } = details;
  const common = { page, excerpt, issues, duplicateId: duplicate_id, savedVersion: saved_version };
  if (kind === "skill" && typeof name === "string")
    return { ...common, entry: { kind, id, details: { name } } };
  if (kind === "achievement" && typeof statement === "string")
    return { ...common, entry: { kind, id, role_id: role_id ?? "", details: { statement } } };
  if (
    typeof current === "boolean" &&
    (start == null || typeof start === "string") &&
    (end == null || typeof end === "string")
  ) {
    if (kind === "role" && typeof title === "string" && typeof employer === "string")
      return { ...common, entry: { kind, id, details: { title, employer, start, end, current } } };
    if (kind === "education" && typeof program === "string" && typeof institution === "string")
      return {
        ...common,
        entry: { kind, id, details: { program, institution, start, end, current } },
      };
  }
  throw Error("Invalid proposal fields");
}

export function importClient(base: string, token: string, signal: AbortSignal) {
  async function send(
    path: string,
    body: BodyInit,
    type: string,
  ): Promise<{ data: unknown; status: number }> {
    const response = await fetch(new URL(`/profile/imports/${path}`, base), {
      method: "POST",
      body,
      signal,
      cache: "no-store",
      redirect: "error",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": type },
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      if (record(data) && typeof data.detail === "string")
        throw new ImportError(
          response.status,
          data.detail,
          uuid(data.candidate_id) ? data.candidate_id : undefined,
          typeof data.field === "string" ? data.field : undefined,
        );
      throw Error("Unexpected import error");
    }
    return { data, status: response.status };
  }
  return {
    async preview(file: File): Promise<Preview> {
      const { data, status } = await send("preview", file, "application/pdf");
      if (
        status !== 200 ||
        !record(data) ||
        typeof data.ticket !== "string" ||
        !data.ticket ||
        typeof data.expires_at !== "number" ||
        !Number.isSafeInteger(data.expires_at) ||
        !Array.isArray(data.candidates) ||
        !data.candidates.length ||
        !Array.isArray(data.skipped_pages) ||
        !data.skipped_pages.every(validPage) ||
        !Array.isArray(data.unmatched) ||
        !data.unmatched.every((u) => record(u) && validPage(u.page) && typeof u.text === "string")
      )
        throw Error("Invalid preview");
      const candidates = data.candidates.map(candidate);
      if (new Set(candidates.map((c) => c.entry.id)).size !== candidates.length)
        throw Error("Repeated candidate");
      return {
        ticket: data.ticket,
        expires_at: data.expires_at,
        candidates,
        skipped_pages: data.skipped_pages,
        unmatched: data.unmatched,
      };
    },
    async confirm(submission: Confirmation): Promise<void> {
      const { data, status } = await send(
        "confirm",
        JSON.stringify(submission),
        "application/json",
      );
      if (record(data) && Array.isArray(data.saved)) {
        if (status === 200 && data.already_applied === true && data.saved.length === 0) return;
        const ids = new Set(submission.selections.map((s) => s.entry.id));
        if (
          status === 201 &&
          data.already_applied === false &&
          ids.size === data.saved.length &&
          data.saved.every((id) => uuid(id) && ids.delete(id))
        )
          return;
      }
      throw Error("Unconfirmed import");
    },
  };
}
