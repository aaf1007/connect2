import { type Account, getAccount } from "@connect2/api-client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { LogOut, LoaderCircle } from "lucide-react";
import { Brand } from "./brand";
import { SignIn } from "./sign-in";
import { Profile } from "./profile";

let client: SupabaseClient | undefined;
type View =
  | "initializing"
  | "checking"
  | "unavailable"
  | "signedOut"
  | "submitting"
  | "signingOut"
  | "signOutFailed"
  | { account: Account; token: string };

export function AccountPanel({ apiUrl }: { apiUrl: string }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const [view, setView] = useState<View>("initializing");
  const [profileOwner, setProfileOwner] = useState("");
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
        setProfileOwner(account.id);
        setView({ account, token });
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

  if (typeof view === "object" || view === "checking" || view === "unavailable") {
    return (
      <>
        <header className="app-bar">
          <div className="bar-inner">
            <Brand />
            <div className="session">
              {typeof view === "object" && (
                <>
                  <span className="avatar" aria-hidden="true">
                    {view.account.email[0].toUpperCase()}
                  </span>
                  <span className="email" title={view.account.email}>
                    {view.account.email}
                  </span>
                </>
              )}
              <button type="button" className="sign-out" aria-label="Sign out" onClick={signOut}>
                <LogOut size={16} />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </header>
        {view === "checking" && (
          <div className="waiting">
            <LoaderCircle className="spinner" />
            Verifying account…
          </div>
        )}
        {view === "unavailable" && (
          <div className="waiting">
            <p role="alert">Could not verify your account.</p>
            <button className="secondary" type="button" onClick={() => verify(retryToken.current)}>
              Retry verification
            </button>
          </div>
        )}
        {profileOwner && (
          <Profile
            key={profileOwner}
            apiUrl={apiUrl}
            token={typeof view === "object" ? view.token : null}
          />
        )}
      </>
    );
  }
  return (
    <>
      <header className="welcome-brand">
        <Brand />
      </header>
      <section className="welcome" aria-label="Account">
        {view === "signOutFailed" ? (
          <div>
            <p role="alert">Could not sign out.</p>
            <button className="secondary" type="button" onClick={signOut}>
              Retry sign-out
            </button>
          </div>
        ) : view === "signingOut" || (view === "initializing" && url && key) ? (
          <div className="waiting">
            <LoaderCircle className="spinner" />
            {view === "signingOut" ? "Signing out…" : "Loading session…"}
          </div>
        ) : (
          <SignIn
            configured={!!url && !!key}
            submitting={view === "submitting"}
            error={error}
            onSubmit={submit}
          />
        )}
      </section>
    </>
  );
}
