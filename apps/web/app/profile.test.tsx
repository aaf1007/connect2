import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Profile } from "./profile";

const apiUrl = "http://localhost:8000";
const id = "6de73edb-acdd-421e-b2c7-14692bfb386f";
const skill = {
  id,
  kind: "skill",
  details: { name: "Python" },
  version: 1,
  source_kind: "manual",
  source_note: "Course",
};
const request = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", request);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
function start(rows: unknown[] = []) {
  request.mockResolvedValueOnce(Response.json(rows));
  return render(<Profile apiUrl={apiUrl} token="abc" />);
}
function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}
function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

test("one submission saves a skill with a note and a stable id", async () => {
  start();
  fireEvent.click(await screen.findByRole("button", { name: "Add skill" }));
  type("Skill name", "Python");
  type("Source note", "Course");
  const pending = Promise.withResolvers<Response>();
  request.mockReturnValueOnce(pending.promise);
  click("Save skill");
  fireEvent.submit(screen.getByRole("form", { name: "Profile entry" }));
  expect(request).toHaveBeenCalledTimes(2);
  const body = JSON.parse(request.mock.calls[1][1].body);
  expect(body).toMatchObject({ kind: "skill", details: skill.details, source_note: "Course" });
  pending.resolve(Response.json({ ...skill, id: body.id }, { status: 201 }));
  await screen.findByText("Python");
  screen.getByText("Course");
  screen.getByText("Added manually");
});

test("cancel discards edits and validation keeps the draft for keyboard correction", async () => {
  start([skill]);
  await screen.findByText("Python");
  click("Edit Python");
  type("Skill name", "Go");
  click("Cancel");
  expect(request).toHaveBeenCalledTimes(1);
  click("Edit Python");
  expect(screen.getByDisplayValue("Python")).toBeTruthy();
  request.mockResolvedValueOnce(
    Response.json({ detail: "This field is required.", field: "name" }, { status: 422 }),
  );
  type("Skill name", "  ");
  fireEvent.submit(screen.getByRole("form", { name: "Profile entry" }));
  await screen.findByText("This field is required.");
  screen.getByDisplayValue("Course");
  request.mockResolvedValueOnce(Response.json({ ...skill, version: 2, details: { name: "Go" } }));
  type("Skill name", "Go");
  click("Save skill");
  await screen.findByText("Go");
  expect(screen.queryByText("Python")).toBeNull();
});

test("confirms removal and explains which achievement blocks a role", async () => {
  const role = {
    ...skill,
    kind: "role",
    details: { employer: "Northwind", title: "Engineer", current: true },
  };
  const child = {
    ...skill,
    kind: "achievement",
    role_id: id,
    id: crypto.randomUUID(),
    details: { statement: "Shipped an app" },
  };
  start([role, child]);
  await screen.findByText("Engineer");
  click("Remove Engineer");
  screen.getByText(/Remove these achievements first/);
  click("Cancel");
  click("Remove Shipped an app");
  click("Cancel");
  expect(request).toHaveBeenCalledTimes(1);
  click("Remove Shipped an app");
  request.mockResolvedValueOnce(new Response(null, { status: 204 }));
  click("Confirm removal");
  await waitFor(() => expect(screen.queryByText("Shipped an app")).toBeNull());
  screen.getByText("Engineer");
});

test("keeps an uncertain create ID and reconciles an identical duplicate", async () => {
  start();
  fireEvent.click(await screen.findByRole("button", { name: "Add skill" }));
  type("Skill name", "Python");
  request.mockRejectedValueOnce(new TypeError("lost response"));
  click("Save skill");
  await screen.findByRole("alert");
  const first = JSON.parse(request.mock.calls[1][1].body);
  request
    .mockResolvedValueOnce(new Response(null, { status: 409 }))
    .mockResolvedValueOnce(Response.json([{ ...skill, id: first.id, source_note: null }]));
  click("Save skill");
  await screen.findByText("Python");
  expect(JSON.parse(request.mock.calls[2][1].body).id).toBe(first.id);
});

test("shows the latest value and retains the draft until an explicit overwrite", async () => {
  start([skill]);
  await screen.findByText("Python");
  click("Edit Python");
  type("Skill name", "Go");
  request
    .mockResolvedValueOnce(new Response(null, { status: 412 }))
    .mockResolvedValueOnce(
      Response.json([{ ...skill, version: 2, details: { name: "TypeScript" } }]),
    );
  click("Save skill");
  await within(screen.getByRole("dialog")).findByText("TypeScript");
  screen.getByDisplayValue("Go");
  expect(request).toHaveBeenCalledTimes(3);
  request.mockResolvedValueOnce(Response.json({ ...skill, version: 3, details: { name: "Go" } }));
  click("Replace saved version");
  await screen.findByText("Go");
  expect(request.mock.calls[3][1].headers.get("If-Match")).toBe('"2"');
});

test("a stale removal needs a new confirmation", async () => {
  start([skill]);
  await screen.findByText("Python");
  click("Remove Python");
  request
    .mockResolvedValueOnce(new Response(null, { status: 412 }))
    .mockResolvedValueOnce(
      Response.json([{ ...skill, version: 2, details: { name: "TypeScript" } }]),
    );
  click("Confirm removal");
  await screen.findByText("TypeScript");
  expect(screen.queryByText("Confirm removal")).toBeNull();
  expect(request).toHaveBeenCalledTimes(3);
});

test("hides a draft during refresh and restores it for the same owner", async () => {
  const panel = start([skill]);
  await screen.findByText("Python");
  click("Edit Python");
  type("Skill name", "Rust");
  panel.rerender(<Profile apiUrl={apiUrl} token={null} />);
  expect(screen.queryByDisplayValue("Rust")).toBeNull();
  request.mockResolvedValueOnce(Response.json([skill]));
  panel.rerender(<Profile apiUrl={apiUrl} token="refreshed" />);
  await screen.findByDisplayValue("Rust");
});

test("Strict Mode starts only one profile load", async () => {
  request.mockImplementation(async () => Response.json([]));
  render(
    <StrictMode>
      <Profile apiUrl={apiUrl} token="verified" />
    </StrictMode>,
  );
  await screen.findByText("Your profile is empty");
  expect(request).toHaveBeenCalledTimes(1);
});

test("keeps the profile visible behind a named editor and dismisses it on Escape", async () => {
  start([skill]);
  await screen.findByText("Python");
  click("Edit Python");
  const modal = screen.getByRole("dialog", { name: "Edit skill" });
  screen.getByText("Python");
  type("Skill name", "Rust");
  fireEvent(modal, new Event("cancel", { cancelable: true }));
  expect(screen.queryByRole("dialog")).toBeNull();
  screen.getByText("Python");
  expect(request).toHaveBeenCalledTimes(1);
});
