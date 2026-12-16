import { CalendarDays, NotebookPen } from "lucide-react";
import type { Draft, Fact } from "@connect2/api-client";

export function emptyDraft(kind: Draft["kind"], roleId?: string): Draft {
  const id = crypto.randomUUID();
  switch (kind) {
    case "role":
      return { id, kind, details: { title: "", employer: "", current: false } };
    case "education":
      return { id, kind, details: { program: "", institution: "", current: false } };
    case "skill":
      return { id, kind, details: { name: "" } };
    case "achievement":
      return { id, kind, role_id: roleId ?? "", details: { statement: "" } };
  }
}

export function editDraft(row: Fact): Draft {
  const { version, source_kind, source_page, ...draft } = row;
  return draft;
}

export function title(entry: Draft): string {
  switch (entry.kind) {
    case "role":
      return entry.details.title;
    case "education":
      return entry.details.program;
    case "achievement":
      return entry.details.statement;
    case "skill":
      return entry.details.name;
  }
}

const monthFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
function month(value?: string | null) {
  if (!value) return null;
  const date = new Date(`${value}-01T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : monthFormat.format(date);
}

export function Summary({ row }: { row: Fact }) {
  const dated = row.kind === "role" || row.kind === "education" ? row.details : null;
  const start = month(dated?.start);
  const finish = dated?.current ? "Present" : month(dated?.end);
  return (
    <div className="summary">
      <strong>{title(row)}</strong>
      {dated && <p>{"employer" in dated ? dated.employer : dated.institution}</p>}
      {dated && (dated.start || finish) && (
        <p className="period">
          <CalendarDays size={14} />
          {start && finish
            ? `${start} – ${finish}`
            : start
              ? `From ${start}`
              : dated.current
                ? "Present"
                : `Ended ${finish}`}
        </p>
      )}
      <div className="provenance">
        <NotebookPen size={13} />
        <span>
          {row.source_kind === "resume"
            ? `Reviewed import · p. ${row.source_page}`
            : "Added manually"}
        </span>
        {row.source_note && <span className="source-note">{row.source_note}</span>}
      </div>
    </div>
  );
}

export type Problem = { message: string; field?: string };
type Props = {
  draft: Draft;
  onChange: (value: Draft) => void;
  problem: Problem | null;
};

export function FactFields({ draft, onChange, problem }: Props) {
  function field(
    name: string,
    label: string,
    value: string,
    onInput: (value: string) => void,
    type = "text",
  ) {
    const error = problem?.field === name;
    return (
      <div className={`field field-${name}`}>
        <label htmlFor={name}>{label}</label>
        {name === "statement" ? (
          <textarea
            id={name}
            rows={3}
            name={name}
            value={value}
            aria-invalid={error}
            aria-describedby={error ? "field-error" : undefined}
            onChange={(event) => onInput(event.target.value)}
          />
        ) : (
          <input
            id={name}
            type={type}
            value={value}
            name={name}
            aria-invalid={error}
            aria-describedby={error ? "field-error" : undefined}
            onChange={(event) => onInput(event.target.value)}
          />
        )}
        {error && (
          <span id="field-error" role="alert">
            {problem.message}
          </span>
        )}
      </div>
    );
  }

  function dates(
    entry: Extract<Draft, { kind: "role" | "education" }>,
    update: (changes: { start?: string | null; end?: string | null; current?: boolean }) => void,
  ) {
    return (
      <>
        {field(
          "start",
          "Start month",
          entry.details.start ?? "",
          (start) => update({ start: start || null }),
          "month",
        )}
        {!entry.details.current &&
          field(
            "end",
            "End month",
            entry.details.end ?? "",
            (end) => update({ end: end || null }),
            "month",
          )}
        <label className="present">
          <input
            type="checkbox"
            checked={entry.details.current}
            onChange={(event) => update({ current: event.target.checked, end: null })}
          />
          Present
        </label>
      </>
    );
  }
  return (
    <div className="fields">
      {draft.kind === "skill" &&
        field("name", "Skill name", draft.details.name, (name) =>
          onChange({ ...draft, details: { name } }),
        )}
      {draft.kind === "achievement" &&
        field("statement", "Achievement", draft.details.statement, (statement) =>
          onChange({ ...draft, details: { statement } }),
        )}
      {draft.kind === "role" && (
        <>
          {field("title", "Job title", draft.details.title, (title) =>
            onChange({ ...draft, details: { ...draft.details, title } }),
          )}
          {field("employer", "Employer", draft.details.employer, (employer) =>
            onChange({ ...draft, details: { ...draft.details, employer } }),
          )}
          {dates(draft, (changes) =>
            onChange({ ...draft, details: { ...draft.details, ...changes } }),
          )}
        </>
      )}
      {draft.kind === "education" && (
        <>
          {field("program", "Program", draft.details.program, (program) =>
            onChange({ ...draft, details: { ...draft.details, program } }),
          )}
          {field("institution", "Institution", draft.details.institution, (institution) =>
            onChange({ ...draft, details: { ...draft.details, institution } }),
          )}
          {dates(draft, (changes) =>
            onChange({ ...draft, details: { ...draft.details, ...changes } }),
          )}
        </>
      )}
      {field("source_note", "Source note", draft.source_note ?? "", (source_note) =>
        onChange({ ...draft, source_note: source_note || null }),
      )}
    </div>
  );
}
