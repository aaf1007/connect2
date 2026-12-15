import { ArrowRight, Eye, EyeOff, Info, LockKeyhole, Mail } from "lucide-react";
import { type FormEvent, useState } from "react";

type Props = {
  configured: boolean;
  submitting: boolean;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function SignIn({ configured, submitting, error, onSubmit }: Props) {
  const [visible, setVisible] = useState(false);
  const reveal = visible && !submitting;
  return (
    <form onSubmit={onSubmit} className="sign-in">
      <h1>Welcome back</h1>
      <p>Sign in to your Connect2 workspace.</p>
      <fieldset disabled={!configured || submitting}>
        <label htmlFor="email">Email</label>
        <div className="input-wrap">
          <Mail size={18} />
          <input
            id="email"
            placeholder="you@example.com"
            name="email"
            type="email"
            autoComplete="email"
            required
          />
        </div>
        <label htmlFor="password">Password</label>
        <div className="input-wrap">
          <LockKeyhole size={18} />
          <input
            id="password"
            placeholder="Enter your password"
            name="password"
            type={reveal ? "text" : "password"}
            autoComplete="current-password"
            required
          />
          <button
            type="button"
            className="icon-button"
            aria-label={reveal ? "Hide password" : "Show password"}
            onClick={() => setVisible(!visible)}
          >
            {reveal ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={submitting || !configured}>
          {submitting ? "Signing in…" : "Sign in"}
          <ArrowRight size={18} />
        </button>
      </fieldset>
      {!configured && (
        <div className="setup-note">
          <Info size={17} />
          <div>
            <strong>Sign-in is unavailable</strong>
            <p>
              With Docker running, restart the app using <code>pnpm dev:auth</code>.
            </p>
          </div>
        </div>
      )}
    </form>
  );
}
