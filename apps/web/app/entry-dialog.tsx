import type { Draft, Fact } from "@connect2/api-client";
import { AlertTriangle, BriefcaseBusiness, GraduationCap, Layers, Trophy, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { FactFields, type Problem, Summary, title } from "./fact-editor";

export const sectionIcons = {
  role: BriefcaseBusiness,
  achievement: Trophy,
  skill: Layers,
  education: GraduationCap,
};

export type Edit = { draft: Draft; version?: number; conflict?: Fact };
type Props = {
  editing: Edit | null;
  removing: Fact | null;
  blockers: Fact[];
  busy: boolean;
  problem: Problem | null;
  onChange: (draft: Draft) => void;
  onClose: () => void;
  onSave: () => void;
};

export function EntryDialog({
  editing,
  removing,
  blockers,
  busy,
  problem,
  onChange,
  onClose,
  onSave,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", ""); // DOM test environments without the dialog API
    el.querySelector<HTMLElement>("input,textarea")?.focus();
    return () => el.close?.();
  }, []);
  useEffect(() => {
    if (problem) dialog.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [problem]);
  const Icon = editing ? sectionIcons[editing.draft.kind] : AlertTriangle;
  const conflict = editing?.conflict;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form
        aria-label="Profile entry"
        className="editor"
        onSubmit={(event) => {
          event.preventDefault();
          if (!conflict && !blockers.length) onSave();
        }}
      >
        <fieldset disabled={busy}>
          <header>
            <span className={removing ? "symbol warning" : "symbol"}>
              <Icon size={19} />
            </span>
            <h2 id="dialog-title">
              {editing
                ? `${editing.version ? "Edit" : "Add"} ${editing.draft.kind}`
                : `Remove ${removing?.kind}?`}
            </h2>
            <button
              type="button"
              className="icon-button"
              aria-label="Close editor"
              onClick={onClose}
            >
              <X size={19} />
            </button>
          </header>
          {conflict && (
            <div className="comparison">
              <h3>Latest saved version</h3>
              <Summary row={conflict} />
              <p>
                This entry changed while you were editing. Compare your draft below before replacing
                it.
              </p>
            </div>
          )}
          {editing && <FactFields draft={editing.draft} problem={problem} onChange={onChange} />}
          {removing && (
            <div className="confirmation">
              <strong>{title(removing)}</strong>
              {blockers.length ? (
                <>
                  <p>Remove these achievements first.</p>
                  <ul>
                    {blockers.map((f) => (
                      <li key={f.id}>{title(f)}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>This also removes the source note. This action cannot be undone.</p>
              )}
            </div>
          )}
          {problem && (!problem.field || problem.field === "entry") && (
            <p role="alert">{problem.message}</p>
          )}
          <div className="controls">
            <button type="button" className="secondary" onClick={onClose}>
              {conflict ? "Use saved version" : "Cancel"}
            </button>
            {conflict ? (
              <button type="button" className="primary" onClick={onSave}>
                Replace saved version
              </button>
            ) : (
              !blockers.length && (
                <button type="submit" className={removing ? "danger" : "primary"}>
                  {busy
                    ? removing
                      ? "Removing…"
                      : "Saving…"
                    : editing
                      ? `Save ${editing.draft.kind}`
                      : "Confirm removal"}
                </button>
              )
            )}
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
