import { type Fact, type Draft, ProfileError, profileClient } from "@connect2/api-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { editDraft, emptyDraft, type Problem, Summary, title } from "./fact-editor";

import { EntryDialog, type Edit, sectionIcons } from "./entry-dialog";
import { ResumeImport } from "./resume-import";
import { Upload, LockKeyhole, Pencil, Plus, Trash2, LoaderCircle } from "lucide-react";

function matches(row: Fact, draft: Draft) {
  if (row.kind !== draft.kind || (row.source_note ?? "") !== (draft.source_note ?? "").trim())
    return false;
  if (draft.kind === "achievement" && (row.kind !== "achievement" || row.role_id !== draft.role_id))
    return false;
  const fields: Record<string, unknown> = draft.details;
  return Object.entries(row.details).every(([key, saved]) => {
    const input = fields[key] ?? null;
    return saved === (typeof input === "string" ? input.trim() : input);
  });
}
type Props = { apiUrl: string; token: string | null };

export function Profile({ apiUrl, token }: Props) {
  const [importing, setImporting] = useState(false);
  const restoreFocus = useRef(false);
  const importButton = useRef<HTMLButtonElement>(null);
  const [facts, setFacts] = useState<Fact[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<Edit | null>(null);
  const [removing, setRemoving] = useState<Fact | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const session = useRef<AbortController | null>(null);
  const loadProfile = useCallback(
    async (signal: AbortSignal): Promise<void> => {
      if (!token || signal.aborted) return;
      try {
        const rows = await profileClient(apiUrl, token, signal).list();
        if (!signal.aborted) setFacts(rows);
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    },
    [apiUrl, token],
  );

  useEffect(() => {
    if (!token) {
      setFailed(false);
      setFacts(null);
      return;
    }
    if (failed) return;
    const controller = new AbortController();
    session.current = controller;
    setBusy(false);
    // Strict Mode disposes its first effect before this microtask runs.
    queueMicrotask(() => loadProfile(controller.signal));
    return () => controller.abort();
  }, [loadProfile, token, failed]);
  useEffect(() => {
    if (!importing && facts && restoreFocus.current) {
      importButton.current?.focus();
      restoreFocus.current = false;
    }
  }, [importing, facts]);
  if (importing)
    return (
      <ResumeImport
        apiUrl={apiUrl}
        token={token}
        facts={facts}
        onRefresh={setFacts}
        refreshFailed={failed}
        onRetry={() => setFailed(false)}
        onClose={(reason) => {
          if (reason === "expired")
            setNotice(
              "Review expired or unavailable. Check your saved entries, then choose Import résumé to start again.",
            );
          if (reason !== "cancel") {
            setFacts(null);
            if (session.current) void loadProfile(session.current.signal);
          }
          restoreFocus.current = true;
          setImporting(false);
        }}
      />
    );

  if (!token) return null;
  if (failed || !facts)
    return (
      <section className="profile profile-status">
        <h1>Career profile</h1>
        {failed ? (
          <>
            <p role="alert">Could not load your profile.</p>
            <button type="button" className="secondary" onClick={() => setFailed(false)}>
              Retry profile
            </button>
          </>
        ) : (
          <p className="waiting">
            <LoaderCircle className="spinner" />
            Loading profile…
          </p>
        )}
      </section>
    );

  function close() {
    setEditing(null);
    setRemoving(null);
    setProblem(null);
  }

  async function submit() {
    const signal = session.current?.signal;
    if (!signal || signal.aborted || !token || busy) return;
    const api = profileClient(apiUrl, token, signal);
    setBusy(true);
    setProblem(null);
    setNotice("");
    try {
      if (editing) {
        const row = await api.save(editing.draft, editing.version);
        if (signal.aborted) return;
        setFacts((current) => [...(current ?? []).filter((f) => f.id !== row.id), row]);
      } else if (removing) {
        await api.remove(removing);
        if (signal.aborted) return;
        setFacts((current) => current?.filter((f) => f.id !== removing.id) ?? []);
      }
      close();
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof ProfileError && error.status === 422) {
        setProblem(error);
        return;
      }
      if (error instanceof ProfileError && [404, 409, 412].includes(error.status)) {
        const latest = await api.list().catch(() => null);
        if (signal.aborted) return;
        if (latest) {
          setFacts(latest);
          if (removing) {
            if (error.status === 409) return;
            close();
            setNotice(
              error.status === 412
                ? "The entry changed. Review it before removing it."
                : "This entry is no longer available.",
            );
            return;
          }
          if (editing) {
            const saved = latest.find((f) => f.id === editing.draft.id);
            if (!saved) {
              setProblem({
                message:
                  "The entry or its role is no longer available. Copy any changes before canceling.",
              });
              return;
            }
            if (error.status === 409 && matches(saved, editing.draft)) {
              close();
              return;
            }
            setEditing({ ...editing, version: saved.version, conflict: saved });
            return;
          }
        }
      }
      setProblem({ message: "Changes could not be confirmed. Please try again." });
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  const achievements = (id: string) =>
    facts.filter((f) => f.kind === "achievement" && f.role_id === id);
  const blockers = removing?.kind === "role" ? achievements(removing.id) : [];
  function add(kind: Draft["kind"], roleId?: string) {
    return (
      <button
        type="button"
        className={
          kind === "achievement" ? "text-action" : kind === "role" ? "primary" : "secondary"
        }
        onClick={() => setEditing({ draft: emptyDraft(kind, roleId) })}
      >
        <Plus size={16} />
        Add {kind}
      </button>
    );
  }

  function entry(row: Fact) {
    return (
      <article className={row.kind} key={row.id}>
        <div className="entry">
          <Summary row={row} />
          <div className="actions">
            <button
              type="button"
              className="icon-button"
              title="Edit"
              aria-label={`Edit ${title(row)}`}
              onClick={() => setEditing({ draft: editDraft(row), version: row.version })}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="icon-button remove"
              title="Remove"
              aria-label={`Remove ${title(row)}`}
              onClick={() => setRemoving(row)}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
        {row.kind === "role" && (
          <div className="children">
            {achievements(row.id).map(entry)}
            {add("achievement", row.id)}
          </div>
        )}
      </article>
    );
  }
  function group(kind: "role" | "skill" | "education", label: string, hint: string) {
    const rows = facts?.filter((f) => f.kind === kind) ?? [];
    const Icon = sectionIcons[kind];
    return (
      <section className={`group group-${kind}`} aria-label={label}>
        <header>
          <span className="symbol">
            <Icon size={19} />
          </span>
          <h2>{label}</h2>
          {add(kind)}
        </header>
        {rows.length ? (
          rows.map(entry)
        ) : (
          <div className="empty-section">
            {kind === "role" && (
              <div className="papers" aria-hidden="true">
                <BriefcaseIllustration />
              </div>
            )}
            <p>{hint}</p>
          </div>
        )}
      </section>
    );
  }
  return (
    <section className="profile" aria-label="Career profile">
      <header className="profile-intro">
        <div className="privacy">
          <LockKeyhole size={13} />
          Private to you
        </div>
        <h1>Career profile</h1>
        <p>
          {facts.length ? (
            "Your work history, skills, and education in one place."
          ) : (
            <>
              <span>Your profile is empty</span>. Start by adding a role, skill, or education.
            </>
          )}
        </p>
        <button
          className="primary"
          type="button"
          ref={importButton}
          onClick={() => {
            setNotice("");
            setImporting(true);
          }}
        >
          <Upload size={15} />
          Import résumé
        </button>
      </header>
      {notice && <p role="alert">{notice}</p>}
      <div className="groups">
        {group("role", "Experience", "Add a role to start tracking your work and achievements.")}
        <div className="side">
          {group("skill", "Skills", "Add the tools and skills you use.")}
          {group("education", "Education", "Add a degree, certification, or course.")}
        </div>
      </div>
      {(editing || removing) && (
        <EntryDialog
          editing={editing}
          removing={removing}
          blockers={blockers}
          busy={busy}
          problem={problem}
          onClose={close}
          onSave={submit}
          onChange={(draft) => {
            if (editing) setEditing({ ...editing, draft });
            setProblem(null);
          }}
        />
      )}
    </section>
  );
}

function BriefcaseIllustration() {
  return (
    <svg aria-hidden="true" width="124" height="88" viewBox="0 0 124 88" fill="none">
      <rect
        x="17"
        y="12"
        width="61"
        height="67"
        rx="7"
        transform="rotate(-12 17 12)"
        fill="#f4f3f2"
        stroke="#dfddda"
      />
      <rect
        x="46"
        y="4"
        width="60"
        height="69"
        rx="7"
        transform="rotate(8 46 4)"
        fill="#fff"
        stroke="#dfddda"
      />
      <path d="m55 18 35 5M54 26l22 3" stroke="#dfddda" strokeWidth="3" strokeLinecap="round" />
      <rect x="49" y="32" width="26" height="14" rx="4" stroke="#353536" strokeWidth="4" />
      <rect x="23" y="40" width="78" height="43" rx="7" fill="#252526" />
      <path d="M23 47q0-7 7-7h64q7 0 7 7v9a90 90 0 0 1-78 0Z" fill="#414143" />
      <rect x="57" y="60" width="10" height="10" rx="2" fill="#edac7e" />
    </svg>
  );
}
