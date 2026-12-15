import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import Dashboard from "./page";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("waits for the health response before showing a connection", async () => {
  const request = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", vi.fn().mockReturnValue(request.promise));
  render(<Dashboard />);
  expect(screen.getByRole("status").textContent).toBe("Checking API…");
  request.resolve(Response.json({ status: "ok" }));
  await screen.findByText("API connected");
});

test("reports a network failure and recovers with a single retry", async () => {
  const retry = Promise.withResolvers<Response>();
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("Offline"))
    .mockReturnValueOnce(retry.promise);
  vi.stubGlobal("fetch", fetch);
  render(<Dashboard />);
  await screen.findByText("API unavailable");
  const button = screen.getByRole("button", { name: "Retry" });
  fireEvent.click(button);
  await screen.findByText("Checking API…");
  expect(button.hasAttribute("disabled")).toBe(true);
  fireEvent.click(button);
  expect(fetch).toHaveBeenCalledTimes(2);
  retry.resolve(Response.json({ status: "ok" }));
  await screen.findByText("API connected");
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
});

test("aborts stalled requests after four seconds and ignores late results", async () => {
  vi.useFakeTimers();
  const request = Promise.withResolvers<Response>();
  const fetch = vi.fn().mockReturnValue(request.promise);
  vi.stubGlobal("fetch", fetch);
  render(<Dashboard />);
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(screen.getByRole("status").textContent).toBe("API unavailable");
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  await act(async () => {
    request.resolve(Response.json({ status: "ok" }));
  });
  expect(screen.getByRole("status").textContent).toBe("API unavailable");
});

test("rejects a server error even with a healthy-looking body", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ status: "ok" }, { status: 503 })),
  );
  render(<Dashboard />);
  await screen.findByText("API unavailable");
});

test("handles malformed JSON", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("invalid")));
  render(<Dashboard />);
  await screen.findByText("API unavailable");
});

test("rejects an unexpected health status", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "down" })));
  render(<Dashboard />);
  await screen.findByText("API unavailable");
});

test("rejects an unexpected response shape", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "ok", error: true })));
  render(<Dashboard />);
  await screen.findByText("API unavailable");
});

test("a completed check keeps its signal intact", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ status: "ok" }));
  vi.stubGlobal("fetch", fetch);
  render(<Dashboard />);
  await screen.findByText("API connected");
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(false);
});

test("Strict Mode starts only one live request and cancels it on unmount", async () => {
  const fetch = vi.fn().mockReturnValue(new Promise(() => {}));
  vi.stubGlobal("fetch", fetch);
  const { unmount } = render(
    <StrictMode>
      <Dashboard />
    </StrictMode>,
  );
  await act(() => Promise.resolve());
  expect(fetch).toHaveBeenCalledTimes(1);
  const signal = fetch.mock.calls[0][1].signal;
  expect(signal.aborted).toBe(false);
  unmount();
  expect(signal.aborted).toBe(true);
});

test("explains missing auth configuration without blocking the API check", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "ok" })));
  render(<Dashboard />);
  await screen.findByText("API connected");
  screen.getByText(/Sign-in is unavailable/);
  screen.getByText("pnpm dev:auth");
  expect(screen.queryByText("pnpm auth:start")).toBeNull();
});
