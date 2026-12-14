import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Dashboard from "./page";

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  refreshSession: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));

const alice = { id: "b52a679d-0920-4608-91ba-bb8956ae3160", email: "alice@example.test" };
const bob = { id: "c52a679d-0920-4608-91ba-bb8956ae3160", email: "bob@example.test" };
const account = vi.fn();
let emit: (event: string, session: { access_token: string } | null) => void;
const session = { access_token: "alice" };
const unsubscribe = vi.fn();

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:55321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-key");
  auth.onAuthStateChange.mockImplementation((callback) => {
    emit = callback;
    callback("INITIAL_SESSION", null);
    return { data: { subscription: { unsubscribe } } };
  });
  vi.stubGlobal(
    "fetch",
    vi.fn((url: URL, options: RequestInit) =>
      url.pathname === "/health"
        ? Promise.resolve(Response.json({ status: "ok" }))
        : account(url, options),
    ),
  );
});

afterEach(() => {
  cleanup();
  const subscriptions = auth.onAuthStateChange.mock.calls.length;
  const cleanups = unsubscribe.mock.calls.length;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
  expect(cleanups).toBe(subscriptions);
});

test("Strict Mode leaves one subscription and unmount cancels pending verification", async () => {
  account.mockImplementation(
    (_url: URL, { signal }: { signal: AbortSignal }) =>
      new Promise<Response>((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      }),
  );
  const { unmount } = render(
    <StrictMode>
      <Dashboard />
    </StrictMode>,
  );
  expect(auth.onAuthStateChange).toHaveBeenCalledTimes(2);
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  act(() => emit("SIGNED_IN", session));
  const signal = account.mock.calls[0][1].signal;
  expect(signal.aborted).toBe(false);
  await act(async () => unmount());
  expect(signal.aborted).toBe(true);
  expect(auth.refreshSession).not.toHaveBeenCalled();
});

function submit() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: alice.email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-only" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

test("submits once and waits for FastAPI before showing the account", async () => {
  auth.signInWithPassword.mockImplementation(() => new Promise(() => {}));
  const result = Promise.withResolvers<Response>();
  account.mockReturnValue(result.promise);
  render(<Dashboard />);
  submit();
  expect(screen.getByRole("button").hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button"));
  expect(auth.signInWithPassword).toHaveBeenCalledTimes(1);
  act(() => emit("SIGNED_IN", session));
  expect(screen.queryByText(alice.email)).toBeNull();
  result.resolve(Response.json(alice));
  await screen.findByText(alice.email);
  expect(account.mock.calls[0][0].pathname).toBe("/me");
  expect(new Headers(account.mock.calls[0][1].headers).get("Authorization")).toBe("Bearer alice");
});

test.each(["unknown email", "wrong password"])(
  "uses a generic error for %s and permits retry",
  async (message) => {
    auth.signInWithPassword.mockResolvedValue({ error: { status: 400, message } });
    render(<Dashboard />);
    submit();
    const error = await screen.findByRole("alert");
    expect(error.textContent).toBe("Check your email and password and try again.");
    expect(screen.getByRole("button", { name: "Sign in" }).hasAttribute("disabled")).toBe(false);
  },
);

test("hides identity on local sign-out and keeps it hidden if sign-out fails", async () => {
  account.mockResolvedValue(Response.json(alice));
  auth.signOut
    .mockResolvedValueOnce({ error: new Error("outage") })
    .mockImplementationOnce(async () => {
      emit("SIGNED_OUT", null);
      return { error: null };
    });
  render(<Dashboard />);
  act(() => emit("SIGNED_IN", session));
  await screen.findByText(alice.email);
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(screen.queryByText(alice.email)).toBeNull();
  const retry = await screen.findByRole("button", { name: "Retry sign-out" });
  act(() => emit("SIGNED_IN", session));
  expect(screen.queryByText(alice.email)).toBeNull();
  fireEvent.click(retry);
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  await screen.findByLabelText("Email");
});

test("ignores Alice's response after switching to Bob", async () => {
  const late = Promise.withResolvers<Response>();
  account.mockReturnValueOnce(late.promise).mockResolvedValueOnce(Response.json(bob));
  render(<Dashboard />);
  act(() => emit("SIGNED_IN", session));
  act(() => emit("SIGNED_IN", { access_token: "bob" }));
  await screen.findByText(bob.email);
  expect(account.mock.calls[0][1].signal.aborted).toBe(true);
  await act(async () => {
    late.resolve(Response.json(alice));
  });
  screen.getByText(bob.email);
  expect(screen.queryByText(alice.email)).toBeNull();
});

test.each([503, 200])(
  "offers verification retry after an unavailable or malformed response (%s)",
  async (status) => {
    account
      .mockResolvedValueOnce(Response.json({ email: "unverified@example.test" }, { status }))
      .mockResolvedValueOnce(Response.json(alice));
    render(<Dashboard />);
    act(() => emit("SIGNED_IN", session));
    const retry = await screen.findByRole("button", { name: "Retry verification" });
    expect(screen.queryByText(/@/)).toBeNull();
    fireEvent.click(retry);
    await screen.findByText(alice.email);
    expect(auth.refreshSession).not.toHaveBeenCalled();
  },
);

test.each([200, 401])("refreshes once and handles the second check (%s)", async (status) => {
  account
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(Response.json(alice, { status }));
  auth.refreshSession.mockImplementation(async () => {
    const next = { access_token: "refreshed" };
    emit("TOKEN_REFRESHED", next);
    return { data: { session: next }, error: null };
  });
  auth.signOut.mockResolvedValue({ error: null });
  render(<Dashboard />);
  act(() => emit("SIGNED_IN", session));
  await waitFor(() => expect(account).toHaveBeenCalledTimes(2));
  if (status === 200) await screen.findByText(alice.email);
  else {
    await screen.findByLabelText("Email");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  }
  expect(auth.refreshSession).toHaveBeenCalledTimes(1);
  expect(new Headers(account.mock.calls[1][1].headers).get("Authorization")).toBe(
    "Bearer refreshed",
  );
});

test.each([400, 503])(
  "distinguishes rejected refresh from a temporary outage (%s)",
  async (status) => {
    account.mockResolvedValueOnce(new Response(null, { status: 401 }));
    auth.refreshSession.mockResolvedValue({ data: { session: null }, error: { status } });
    auth.signOut.mockResolvedValue({ error: null });
    render(<Dashboard />);
    act(() => emit("SIGNED_IN", session));
    if (status === 400) await screen.findByLabelText("Email");
    else await screen.findByText("Retry verification");
    expect(auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(account).toHaveBeenCalledTimes(1);
  },
);

test("signing out while verification is pending cancels the request", async () => {
  const response = Promise.withResolvers<Response>();
  account.mockReturnValue(response.promise);
  auth.signOut.mockResolvedValue({ error: null });
  render(<Dashboard />);
  act(() => emit("SIGNED_IN", session));
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await screen.findByLabelText("Email");
  await act(async () => {
    response.resolve(Response.json(alice));
  });
  expect(screen.queryByText(alice.email)).toBeNull();
});
