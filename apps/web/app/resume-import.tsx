import {
  type Confirmation,
  type Fact,
  type Preview,
  ImportError,
  importClient,
  profileClient,
} from "@connect2/api-client";
import { ArrowRight, Check, ChevronRight, FileText, Upload, TriangleAlert } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { FactFields, title } from "./fact-editor";
import {
  type ReviewItem,
  type ReviewRow,
  hasParent,
  isMissingMonth,
  missingMonths,
  reviewEntries,
} from "./review-entries";
import "./resume-import.css";

type Props = {
  apiUrl: string;
  token: string | null;
  facts: Fact[] | null;
  onClose: (reason: "cancel" | "reload" | "expired") => void;
  onRefresh: (facts: Fact[]) => void;
  refreshFailed: boolean;
  onRetry: () => void;
};
type Phase = "idle" | "reading" | "saving" | "uncertain";

// A deadline leaves the review open for retry. Session cancellation discards late responses.
function requestSignal(control: AbortController): AbortSignal {
  return AbortSignal.any([control.signal, AbortSignal.timeout(30_000)]);
}

function candidateStatus({ item, issue, duplicate }: ReviewRow): string {
  if (!item.included) return duplicate ? "Duplicate" : "Skipped";
  return issue ? "Needs attention" : "Ready";
}

function UnclassifiedText({ parts }: { parts: Preview["unmatched"] }): ReactElement | null {
  if (!parts.length) return null;
  const pages = new Map<number, string[]>();
  for (const { page, text } of parts) {
    const lines = pages.get(page);
    if (lines) lines.push(text);
    else pages.set(page, [text]);
  }
  return (
    <details className="review-note">
      <summary>Unclassified text for manual review ({parts.length})</summary>
      {Array.from(pages, ([page, lines]) => (
        <p key={page}>
          Page {page} · {lines.join(" · ")}
        </p>
      ))}
    </details>
  );
}

export function ResumeImport({
  apiUrl,
  token,
  facts,
  onClose,
  onRefresh,
  refreshFailed,
  onRetry,
}: Props): ReactElement | null {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Omit<Preview, "candidates"> | null>(null);
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [active, setActive] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<ImportError | null>(null);
  const [warning, setWarning] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const frozen = useRef<Confirmation | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const editor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (token) {
      setPhase((current) => {
        if (current === "saving") return "uncertain";
        if (current === "reading") return "idle";
        return current;
      });
    }
    return () => pending.current?.abort();
  }, [token]);
  useEffect(() => {
    if (preview) editor.current?.focus({ preventScroll: true });
    else heading.current?.focus({ preventScroll: true });
  }, [preview]);
  useEffect(() => {
    if (!preview || !token || phase === "saving") return;
    const duration = preview.expires_at * 1000 - Date.now();
    const warn = setTimeout(() => setWarning(true), Math.max(0, duration - 120000));
    const expiry = setTimeout(() => onClose("expired"), Math.max(0, duration));
    return () => {
      clearTimeout(warn);
      clearTimeout(expiry);
    };
  }, [preview, phase, token, onClose]);
  if (!token) return null;
  if (refreshFailed)
    return (
      <section className="profile profile-status">
        <p role="alert">Could not refresh your profile. Your review is still open.</p>
        <button type="button" className="secondary" onClick={onRetry}>
          Retry profile
        </button>
        <button type="button" className="secondary" onClick={() => onClose("cancel")}>
          Cancel
        </button>
      </section>
    );
  if (!facts) return <p className="waiting">Refreshing your profile…</p>;
  const { roles, rows, selections, blockedIndexes } = reviewEntries(items, facts);
  const row = rows[active];
  const current = row?.item;
  const entry = current?.entry;
  const busy = phase === "reading" || phase === "saving";
  const locked = phase === "uncertain" || busy;
  const issue = error?.candidateId === entry?.id ? error : null;
  function change(update: Partial<ReviewItem>, index: number = active): void {
    setItems((previous) =>
      previous.map((item, i) => (i === index ? { ...item, ...update } : item)),
    );
    setError(null);
  }
  function focusEntry(index: number): void {
    setActive(index);
    requestAnimationFrame(() => editor.current?.focus());
  }

  function savedVersion(roleId: string): number | null {
    return facts?.find((fact) => fact.kind === "role" && fact.id === roleId)?.version ?? null;
  }

  function beginRequest(nextPhase: "reading" | "saving"): AbortController | null {
    if (pending.current && !pending.current.signal.aborted) return null;
    const control = new AbortController();
    pending.current = control;
    setPhase(nextPhase);
    setError(null);
    return control;
  }

  async function read(file: File, token: string): Promise<void> {
    const control = beginRequest("reading");
    if (!control) return;
    try {
      const { candidates, ...review } = await importClient(
        apiUrl,
        token,
        requestSignal(control),
      ).preview(file);
      if (control.signal.aborted) return;
      const entries: ReviewItem[] = candidates.map((candidate) => ({
        ...candidate,
        included: !candidate.duplicateId,
        parentVersion:
          candidate.entry.kind === "achievement" ? savedVersion(candidate.entry.role_id) : null,
        unknown: [],
      }));
      setActive(reviewEntries(entries, facts ?? []).blockedIndexes[0] ?? 0);
      setItems(entries);
      setFile(null);
      setPreview(review);
    } catch (e) {
      if (!control.signal.aborted)
        setError(
          e instanceof ImportError ? e : new ImportError(0, "Could not read this PDF. Try again."),
        );
    } finally {
      if (!control.signal.aborted) {
        pending.current = null;
        setPhase("idle");
      }
    }
  }

  async function save(body: Confirmation, token: string): Promise<void> {
    const control = beginRequest("saving");
    if (!control) return;
    frozen.current = body;
    try {
      await importClient(apiUrl, token, requestSignal(control)).confirm(body);
      if (!control.signal.aborted) onClose("reload");
    } catch (e) {
      if (control.signal.aborted) return;
      if (!(e instanceof ImportError) || e.status >= 500) {
        setPhase("uncertain");
        return;
      }
      if (e.status === 410 || (e.status === 404 && !e.candidateId)) {
        onClose("expired");
        return;
      }
      frozen.current = null;
      if (e.status === 404 || e.status === 409) {
        const latest = await profileClient(apiUrl, token, requestSignal(control))
          .list()
          .catch(() => null);
        if (control.signal.aborted) return;
        if (latest) onRefresh(latest);
        if (e.field === "role_id")
          setItems((prev) =>
            prev.map((item) =>
              item.entry.id === e.candidateId && item.entry.kind === "achievement"
                ? { ...item, entry: { ...item.entry, role_id: "" } }
                : item,
            ),
          );
      }
      const index = items.findIndex((item) => item.entry.id === e.candidateId);
      if (index >= 0) focusEntry(index);
      setError(e);
      setPhase("idle");
    } finally {
      if (!control.signal.aborted) pending.current = null;
    }
  }
  const count = selections.length;
  const similar =
    entry?.kind === "role"
      ? facts.find(
          (saved) =>
            saved.kind === "role" &&
            saved.details.title.toLowerCase() === entry.details.title.toLowerCase() &&
            saved.details.employer.toLowerCase() === entry.details.employer.toLowerCase(),
        )
      : undefined;
  return (
    <section className="profile import-view" aria-label="Résumé import">
      <header className="profile-intro">
        <h1 tabIndex={-1} ref={heading}>
          {preview ? "Review your entries" : "Import résumé"}
        </h1>
        <p>
          {preview
            ? "Only selected entries will be added. Your saved entries stay as they are."
            : "Choose a text-based PDF to review before saving."}
        </p>
      </header>
      {!preview ? (
        <div className="file-panel">
          <label className="file-picker">
            <Upload size={24} />
            <span>{file?.name ?? "Choose PDF"}</span>
            <small>
              {file
                ? `${(file.size / 1024).toFixed(1)} KB · Choose another file`
                : "Up to 5 MiB · 10 pages · Selectable text"}
            </small>
            <input
              type="file"
              accept="application/pdf,.pdf"
              aria-label="Choose PDF"
              disabled={busy}
              onChange={(event) => {
                const next = event.target.files?.[0];
                if (!next) return;
                event.target.value = "";
                setError(null);
                setFile(next);
              }}
            />
          </label>
          <p>
            Review lasts 30 minutes or until you reload or sign out. The PDF isn’t saved. Only
            confirmed entries go into your profile.
          </p>
          {file && <p>Limit of 5 MiB and 10 pages.</p>}
          {error && <p role="alert">{error.message}</p>}
          <div className="import-actions">
            <button type="button" className="secondary" onClick={() => onClose("cancel")}>
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              disabled={!file || busy}
              onClick={() => file && read(file, token)}
            >
              {busy ? "Reading PDF…" : "Review PDF"}
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      ) : (
        <div className="review-panel">
          <div className="review-top">
            <p role="status">
              {count} selected · {blockedIndexes.length}{" "}
              {blockedIndexes.length === 1 ? "needs" : "need"} attention · {items.length - count}{" "}
              skipped
            </p>
            <span>
              Review closes at{" "}
              {new Date(preview.expires_at * 1000).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
          </div>
          {warning && (
            <p role="alert">Less than two minutes left. After expiry, choose the PDF again.</p>
          )}
          {preview.skipped_pages.length > 0 && (
            <p className="review-note">
              No selectable text on pages {preview.skipped_pages.join(", ")}. Check these manually.
            </p>
          )}
          <UnclassifiedText parts={preview.unmatched} />
          <div className="review-layout">
            <fieldset className="candidate-list" disabled={locked} aria-label="Proposed entries">
              {rows.map((candidate, index) => {
                const { item, issue } = candidate;
                const name = title(item.entry) || item.entry.kind;
                return (
                  <div key={item.entry.id} className="candidate" data-active={index === active}>
                    <input
                      type="checkbox"
                      aria-label={`Include ${name}`}
                      checked={item.included}
                      onChange={(event) => change({ included: event.target.checked }, index)}
                    />
                    <button
                      type="button"
                      aria-pressed={index === active}
                      onClick={() => focusEntry(index)}
                    >
                      <span>
                        <strong>{name}</strong>
                        <small>
                          {item.entry.kind} · {candidateStatus(candidate)}
                        </small>
                      </span>
                      {issue ? (
                        <TriangleAlert size={16} color="var(--danger)" />
                      ) : item.included ? (
                        <Check size={16} />
                      ) : (
                        <ChevronRight size={16} />
                      )}
                    </button>
                  </div>
                );
              })}
            </fieldset>
            <div className="review-editor" ref={editor} tabIndex={-1}>
              <details
                className="excerpt"
                key={entry.id}
                open={
                  typeof window !== "undefined" && window.matchMedia?.("(min-width: 721px)").matches
                }
              >
                <summary>
                  <FileText size={15} /> Source · Page {current.page}
                </summary>
                <p>{current.excerpt}</p>
              </details>
              {similar?.kind === "role" && (
                <p className="review-note">
                  Saved role · {similar.details.title} at {similar.details.employer} (
                  {similar.details.start ?? "Unknown start"} –{" "}
                  {similar.details.current ? "Present" : (similar.details.end ?? "Unknown end")})
                </p>
              )}
              {!current.included ? (
                <p className="review-note">
                  {row.duplicate ? "This matches another entry. " : ""}Check the box to include and
                  edit it.
                </p>
              ) : (
                <fieldset disabled={locked}>
                  {row.issue && <p className="issue">{row.issue}</p>}
                  {entry.kind === "achievement" && (
                    <label className="parent-field">
                      Role
                      <select
                        value={hasParent(current, roles) ? entry.role_id : ""}
                        onChange={(e) =>
                          change({
                            entry: { ...entry, role_id: e.target.value },
                            parentVersion: savedVersion(e.target.value),
                          })
                        }
                      >
                        <option value="">Choose a role</option>
                        {roles.map((role) => (
                          <option key={role.id} value={role.id}>
                            {role.details.title} · {role.details.employer}{" "}
                            {"version" in role ? "(saved)" : "(new)"} {role.details.start ?? ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <FactFields
                    draft={entry}
                    onChange={(entry) =>
                      change({
                        entry,
                        unknown: current.unknown.filter((field) => isMissingMonth(entry, field)),
                      })
                    }
                    problem={issue}
                  />
                  <div className="unknown">
                    {missingMonths(current).map((name) => (
                      <label key={name}>
                        <input
                          type="checkbox"
                          checked={current.unknown.includes(name)}
                          onChange={(event) =>
                            change({
                              unknown: event.target.checked
                                ? [...current.unknown, name]
                                : current.unknown.filter((n) => n !== name),
                            })
                          }
                        />{" "}
                        Leave {name} unknown
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </div>
          </div>
          {error && <p role="alert">{error.message}</p>}
          {phase === "uncertain" && (
            <p role="alert">
              The save could not be confirmed. Retry the same entries or reload your profile to
              check.
            </p>
          )}
          <div className="import-actions">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => onClose(phase === "uncertain" ? "reload" : "cancel")}
            >
              {phase === "uncertain" ? "Reload profile" : "Cancel"}
            </button>
            {blockedIndexes.length > 0 && (
              <button
                type="button"
                className="text-action"
                disabled={locked}
                onClick={() => focusEntry(blockedIndexes[0])}
              >
                Review issue
              </button>
            )}
            <button
              type="button"
              className="primary"
              disabled={busy || (phase !== "uncertain" && (!count || !!blockedIndexes.length))}
              onClick={() => save(frozen.current ?? { ticket: preview.ticket, selections }, token)}
            >
              {busy
                ? "Saving…"
                : phase === "uncertain"
                  ? "Retry save"
                  : `Add ${count} ${count === 1 ? "entry" : "entries"}`}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
