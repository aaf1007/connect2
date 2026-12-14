import { type Account, getAccount } from "@connect2/api-client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

let client: SupabaseClient | undefined;
type View =
  | "initializing"
  | "checking"
  | "unavailable"
  | "signedOut"
  | "submitting"
  | "signingOut"
  | "signOutFailed"
  | Account;

export function AccountPanel({ apiUrl }: { apiUrl: string }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const [view, setView] = useState<View>("initializing");
  const [error, setError] = useState("");
  const signingOut = useRef(false);
  const request = useRef<AbortController | null>(null);

  const retryToken = useRef("");
  const signOut = useCallback(async () => {
    if (!client) return;
    signingOut.current = true;
    retryToken.current = "";
    request.current?.abort();
    setView("signingOut");
    const { error } = await client.auth.signOut({ scope: "local" }).catch(() => ({ error: true }));
    if (!signingOut.current) return;
    signingOut.current = !!error;
    setView(error ? "signOutFailed" : "signedOut");
  }, []);

  const refreshing = useRef<AbortController | null>(null);
  const verify = useCallback(
    async (token: string) => {
      const controller = new AbortController();
      request.current = controller;
      setView("checking");
      try {
        let account = await getAccount(apiUrl, token, controller.signal);
        if (controller.signal.aborted || !client) return;
        if (!account) {
          refreshing.current = controller;
          const { data, error } = await client.auth.refreshSession();
          if (controller.signal.aborted) return;
          if (error && ![400, 401, 403].includes(error.status ?? 0)) throw error;
          if (error || !data.session) return void signOut();
          token = data.session.access_token;
          account = await getAccount(apiUrl, token, controller.signal);
          if (controller.signal.aborted) return;
        }
        if (!account) return void signOut();
        retryToken.current = "";
        setView(account);
      } catch {
        if (controller.signal.aborted) return;
        retryToken.current = token;
        setView("unavailable");
      } finally {
        if (refreshing.current === controller) refreshing.current = null;
        if (request.current === controller) request.current = null;
      }
    },
    [apiUrl, signOut],
  );

  useEffect(() => {
    if (!url || !key) return;
    client ??= createClient(url, key, { auth: { detectSessionInUrl: false } });
    const { data } = client.auth.onAuthStateChange((event, session) => {
      // The explicit refresh in verify already rechecks the new token.
      if (
        event === "TOKEN_REFRESHED" &&
        refreshing.current &&
        refreshing.current === request.current
      )
        return;
      if (signingOut.current && session) return;
      if (!session) signingOut.current = false;
      request.current?.abort();
      retryToken.current = "";
      setError("");
      if (!session) return setView("signedOut");
      void verify(session.access_token);
    });
    return () => {
      data.subscription.unsubscribe();
      request.current?.abort();
    };
  }, [url, key, verify]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || view !== "signedOut") return;
    const data = new FormData(event.currentTarget);
    setView("submitting");
    setError("");
    const { error } = await client.auth
      .signInWithPassword({
        email: String(data.get("email")).trim(),
        password: String(data.get("password")),
      })
      .catch(() => ({ error: { status: 0 } }));
    if (error) {
      setView("signedOut");
      setError(
        error.status === 400
          ? "Check your email and password and try again."
          : "Could not sign in. Please try again.",
      );
    }
  }

  if (!url || !key)
    return (
      <div>
        <h2>Sign-in is unavailable</h2>
        <p>Configure Supabase to sign in. You can still check the API connection below.</p>
      </div>
    );
  if (view === "signingOut") return <div>Signing out…</div>;
  if (view === "signOutFailed")
    return (
      <div>
        <p role="alert">Could not sign out.</p>
        <button type="button" onClick={signOut}>
          Retry sign-out
        </button>
      </div>
    );
  if (typeof view === "object")
    return (
      <div>
        <h2>Signed in</h2>
        <p>{view.email}</p>
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </div>
    );
  if (view === "unavailable")
    return (
      <div>
        <p role="alert">Could not verify your account.</p>
        <button type="button" onClick={() => verify(retryToken.current)}>
          Retry verification
        </button>
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </div>
    );
  if (view === "initializing") return <div>Loading session…</div>;
  if (view === "checking")
    return (
      <div>
        Verifying account…
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </div>
    );
  return (
    <form onSubmit={submit}>
      <h2>Sign in</h2>
      <label>
        Email
        <input
          placeholder="you@example.com"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </label>
      <label>
        Password
        <input
          placeholder="Enter your password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={view === "submitting"}>
        {view === "submitting" ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
