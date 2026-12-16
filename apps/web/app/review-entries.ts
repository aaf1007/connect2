import type { Candidate, Draft, Fact, Selection } from "@connect2/api-client";
import { title } from "./fact-editor";

type MonthField = "start" | "end";

export type ReviewItem = Candidate & {
  included: boolean;
  parentVersion: number | null;
  unknown: MonthField[];
};
type Role = Extract<Fact | Draft, { kind: "role" }>;
export type ReviewRow = { item: ReviewItem; duplicate: boolean; issue: string };
type Review = {
  roles: Role[];
  rows: ReviewRow[];
  selections: Selection[];
  blockedIndexes: number[];
};

function normalized(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}
function fingerprint(entry: Draft | Fact): string {
  const keys = [entry.kind, normalized(title(entry))];
  if (entry.kind === "achievement") keys.push(entry.role_id);
  if (entry.kind === "education" || entry.kind === "role") {
    const { details } = entry;
    keys.push(
      normalized("employer" in details ? details.employer : details.institution),
      details.start ?? "",
      details.current ? "present" : (details.end ?? ""),
    );
  }
  return JSON.stringify(keys);
}

export function isMissingMonth(entry: Draft, field: MonthField): boolean {
  if (entry.kind !== "role" && entry.kind !== "education") return false;
  if (field === "end" && entry.details.current) return false;
  return !entry.details[field];
}

export function missingMonths(item: ReviewItem): MonthField[] {
  return (["start", "end"] as const).filter(
    (field) => item.issues.includes(field) && isMissingMonth(item.entry, field),
  );
}

export function hasParent(item: ReviewItem, roles: Role[]): boolean {
  const { entry } = item;
  return (
    entry.kind === "achievement" &&
    roles.some(
      (role) =>
        role.id === entry.role_id &&
        ("version" in role ? role.version : null) === item.parentVersion,
    )
  );
}

function blocker(item: ReviewItem, roles: Role[]): string {
  const { entry } = item;
  if (!title(entry).trim()) return "Complete the required text.";
  if (entry.kind === "role" && !entry.details.employer.trim()) return "Enter an employer.";
  if (entry.kind === "education" && !entry.details.institution.trim())
    return "Enter an institution.";
  if (entry.kind === "achievement" && !hasParent(item, roles))
    return "Choose a role for this achievement.";
  if (entry.kind === "role" || entry.kind === "education") {
    const { start, end } = entry.details;
    if (start && end && start > end) return "End month must be on or after start month.";
    if (missingMonths(item).some((field) => !item.unknown.includes(field)))
      return "Check the dates or mark missing months unknown.";
  }
  return "";
}

export function reviewEntries(items: ReviewItem[], facts: Fact[]): Review {
  const roles: Role[] = [
    ...facts,
    ...items.filter((item) => item.included).map((item) => item.entry),
  ].filter((row): row is Role => row.kind === "role");
  const seen = new Set(facts.map(fingerprint));
  const selections: Selection[] = [];
  const blockedIndexes: number[] = [];
  const rows = items.map((item, index) => {
    const { entry } = item;
    const key = fingerprint(entry);
    const duplicate = seen.has(key);
    if (!item.included) return { item, duplicate, issue: "" };

    const issue = blocker(item, roles) || (duplicate ? "Duplicate. Edit or skip this entry." : "");
    if (issue) blockedIndexes.push(index);
    selections.push({ entry, unknown: item.unknown, parent_version: item.parentVersion });
    seen.add(key);
    return { item, duplicate, issue };
  });
  return { roles, rows, selections, blockedIndexes };
}
