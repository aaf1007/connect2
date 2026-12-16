import type { Preview } from "@connect2/api-client";
import { type RenderResult, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Profile } from "./profile";

const role = crypto.randomUUID(),
  bullet = crypto.randomUUID(),
  skill = crypto.randomUUID();
const request = vi.fn();
const original = {
  id: crypto.randomUUID(),
  kind: "skill",
  details: { name: "Python" },
  source_kind: "manual",
  source_note: null,
  version: 1,
};
const savedRole = {
  ...original,
  kind: "role",
  id: role,
  details: { title: "Analyst", employer: "West", current: false },
};
const designer = {
  id: role,
  kind: "role",
  page: 1,
  excerpt: "Designer at Northwind (2021–2023)",
  details: { title: "Designer", employer: "Northwind", current: false },
  issues: ["start", "end"],
};
const achievement = {
  id: bullet,
  role_id: role,
  kind: "achievement",
  page: 1,
  excerpt: "Improved speed 24%",
  details: { statement: "Improved speed 24%" },
  issues: [],
};
const python = {
  id: skill,
  kind: "skill",
  page: 2,
  excerpt: "Python",
  details: { name: "Python" },
  issues: [],
  duplicate_id: original.id,
  saved_version: 1,
};
type PreviewFixture = Omit<Preview, "candidates"> & { candidates: unknown[] };

function preview(entries: unknown[] = [designer, achievement, python]): PreviewFixture {
  return {
    ticket: "test",
    expires_at: Math.floor(Date.now() / 1000) + 1800,
    skipped_pages: [3],
    unmatched: [{ page: 2, text: "Unclassified note" }],
    candidates: entries,
  };
}
const profile = <Profile apiUrl="http://localhost:8000" token="abc" />;
async function choose(saved: unknown[] = [original]): Promise<RenderResult> {
  vi.stubGlobal("fetch", request);
  request.mockResolvedValueOnce(Response.json(saved));
  const view = render(profile);
  fireEvent.click(await screen.findByRole("button", { name: "Import résumé" }));
  selectFile("first.pdf");
  expect(request).toHaveBeenCalledTimes(1);
  return view;
}
function selectFile(name: string): void {
  fireEvent.change(screen.getByLabelText(/Choose PDF/), {
    target: { files: [new File(["example"], name, { type: "application/pdf" })] },
  });
}
function click(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
test("reviews without writing, skips duplicates and blocks unresolved dates and parents", async () => {
  await choose();
  selectFile("second.pdf");
  expect(request).toHaveBeenCalledTimes(1);
  request.mockResolvedValueOnce(Response.json(preview()));
  click("Review PDF");
  await screen.findByText(/Designer at Northwind/);
  expect(screen.getByRole("button", { name: "Add 2 entries" }).hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByLabelText("Leave start unknown"));
  fireEvent.change(screen.getByLabelText("End month"), { target: { value: "2023-03" } });
  expect(screen.getByRole("button", { name: "Add 2 entries" }).hasAttribute("disabled")).toBe(
    false,
  );
  fireEvent.click(screen.getByLabelText("Include Designer"));
  expect(screen.getByRole("button", { name: "Add 1 entry" }).hasAttribute("disabled")).toBe(true);
  click("Cancel");
  expect(request).toHaveBeenCalledTimes(2);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Import résumé" }));
});
test("aborts a pending PDF on account change", async () => {
  const view = await choose();
  const pending = Promise.withResolvers<Response>();
  request.mockReturnValueOnce(pending.promise);
  click("Review PDF");
  request.mockResolvedValueOnce(Response.json([]));
  view.rerender(<Profile key="another" apiUrl="http://localhost:8000" token="next" />);
  expect(request.mock.calls[1][1].signal.aborted).toBe(true);
  pending.resolve(Response.json(preview()));
  await screen.findByText("Your profile is empty");
  expect(screen.queryByText(/Northwind/)).toBeNull();
});

test("preserves a frozen request through a lost response and reloads confirmed facts", async () => {
  await choose();
  const newSkill = { ...python, details: { name: "C++" }, duplicate_id: null, saved_version: null };
  request.mockResolvedValueOnce(Response.json(preview([newSkill])));
  click("Review PDF");
  await screen.findByLabelText("Skill name");
  fireEvent.change(screen.getByLabelText("Skill name"), { target: { value: "C#" } });
  request.mockRejectedValueOnce(new TypeError("offline"));
  click("Add 1 entry");
  await screen.findByText("Retry save");
  expect(screen.getByLabelText("Skill name").matches(":disabled")).toBe(true);
  request.mockResolvedValueOnce(Response.json({ already_applied: true, saved: [] }));
  request.mockResolvedValueOnce(
    Response.json([
      { ...original, source_kind: "resume", source_page: 2, details: { name: "C#" } },
    ]),
  );
  click("Retry save");
  await screen.findByText("Reviewed import · p. 2");
  expect(request.mock.calls[2][1].body).toEqual(request.mock.calls[3][1].body);
});

test("an expired review explains why it closed and offers re-upload", async () => {
  await choose();
  request.mockResolvedValueOnce(Response.json({ ...preview(), expires_at: 1 }));
  request.mockResolvedValueOnce(Response.json([original]));
  click("Review PDF");
  await screen.findByText(/Review expired/);
  await screen.findByRole("button", { name: "Import résumé" });
});

test("a saved role change requires choosing its new version", async () => {
  const saved = { ...savedRole, version: 2 };
  await choose([saved]);
  request.mockResolvedValueOnce(Response.json(preview([achievement])));
  click("Review PDF");
  await screen.findByLabelText("Role");
  request.mockResolvedValueOnce(
    Response.json(
      { candidate_id: bullet, field: "role_id", detail: "Select again" },
      { status: 409 },
    ),
  );
  request.mockResolvedValueOnce(Response.json([{ ...saved, version: 3 }]));
  click("Add 1 entry");
  await screen.findByText(/Choose a role for this/);
  expect(screen.getByLabelText<HTMLSelectElement>("Role").value).toBe("");
  fireEvent.change(screen.getByLabelText("Role"), { target: { value: role } });
  request.mockRejectedValueOnce(new Error());
  click("Add 1 entry");
  await screen.findByText("Retry save");
  expect(JSON.parse(request.mock.calls[2][1].body).selections[0].parent_version).toBe(2);
  expect(JSON.parse(request.mock.calls[4][1].body).selections[0].parent_version).toBe(3);
});

test("same-account verification hides a review and allows a failed profile reload to retry", async () => {
  const view = await choose();
  request.mockResolvedValueOnce(Response.json(preview()));
  click("Review PDF");
  await screen.findByLabelText("Job title");
  fireEvent.change(screen.getByLabelText("Job title"), { target: { value: "My draft" } });
  view.rerender(<Profile apiUrl="http://localhost:8000" token={null} />);
  expect(screen.queryByLabelText("Job title")).toBeNull();
  request.mockRejectedValueOnce(new Error());
  view.rerender(<Profile apiUrl="http://localhost:8000" token="refreshed" />);
  await screen.findByText("Retry profile");
  request.mockResolvedValueOnce(Response.json([original]));
  click("Retry profile");
  await screen.findByDisplayValue("My draft");
});

test("refreshing the same session cannot silently change the chosen parent version", async () => {
  const view = await choose([savedRole]);
  request.mockResolvedValueOnce(Response.json(preview([achievement])));
  click("Review PDF");
  await screen.findByLabelText("Role");
  view.rerender(<Profile apiUrl="http://localhost:8000" token={null} />);
  request.mockResolvedValueOnce(Response.json([{ ...savedRole, version: 2 }]));
  view.rerender(<Profile apiUrl="http://localhost:8000" token="refreshed" />);
  await screen.findByLabelText("Role");
  expect(screen.getByLabelText<HTMLSelectElement>("Role").value).toBe("");
  expect(screen.getByRole("button", { name: "Add 1 entry" }).hasAttribute("disabled")).toBe(true);
});

test("verification aborts a pending upload even when the profile stays mounted", async () => {
  const view = await choose();
  const pending = Promise.withResolvers<Response>();
  request.mockReturnValueOnce(pending.promise);
  click("Review PDF");
  view.rerender(<Profile apiUrl="http://localhost:8000" token={null} />);
  expect(request.mock.calls[1][1].signal.aborted).toBe(true);
  pending.resolve(Response.json(preview()));
  request.mockResolvedValueOnce(Response.json([original]));
  view.rerender(<Profile apiUrl="http://localhost:8000" token="refreshed" />);
  await screen.findByText("Review PDF");
  expect(screen.queryByText(/Northwind/)).toBeNull();
});

test("a stalled save times out with edits intact and offers an identical retry", async () => {
  await choose();
  request.mockResolvedValueOnce(Response.json(preview([designer])));
  click("Review PDF");
  await screen.findByLabelText("Job title");
  fireEvent.change(screen.getByLabelText("Job title"), { target: { value: "My draft" } });
  fireEvent.click(screen.getByLabelText("Leave start unknown"));
  fireEvent.click(screen.getByLabelText("Leave end unknown"));
  const deadline = new AbortController();
  const timer = vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
  try {
    request.mockImplementationOnce(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () =>
            reject(new DOMException("Timed out", "TimeoutError")),
          );
        }),
    );
    click("Add 1 entry");
    deadline.abort();
    await screen.findByText("Retry save");
    expect(screen.getByDisplayValue("My draft")).toBeTruthy();
  } finally {
    timer.mockRestore();
  }
});
