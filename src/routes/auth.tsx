import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";

type AuthSearch = { error?: string };

const LINK_EXPIRED =
  "This sign-in link has expired or was opened in a different browser. Request a new one.";
const GENERIC_AUTH_ERROR = "Sign-in failed. Please try again.";

// Known Supabase / OAuth error codes → fixed copy. The raw query value is never rendered.
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  link_invalid: LINK_EXPIRED,
  otp_expired: LINK_EXPIRED,
  flow_state_expired: LINK_EXPIRED,
  flow_state_not_found: LINK_EXPIRED,
  bad_code_verifier: LINK_EXPIRED,
  access_denied: "Sign-in was cancelled.",
  signup_disabled: "New sign-ups are currently disabled.",
  email_not_confirmed: "Please confirm your email address first.",
  user_banned: "This account has been disabled.",
};

function authErrorMessage(code: string): string {
  return Object.prototype.hasOwnProperty.call(AUTH_ERROR_MESSAGES, code)
    ? AUTH_ERROR_MESSAGES[code]
    : GENERIC_AUTH_ERROR;
}

type MagicLinkState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; email: string }
  | { kind: "error"; message: string };

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): AuthSearch =>
    typeof search.error === "string" && search.error ? { error: search.error } : {},
  head: () => ({
    meta: [
      { title: "Sign in — Grit" },
      { name: "description", content: "Sign in to Grit to sync your hero across devices." },
      { property: "og:title", content: "Sign in — Grit" },
      {
        property: "og:description",
        content: "Sign in to Grit to sync your hero across devices.",
      },
    ],
  }),
  component: AuthPage,
});

function redirectUrl(): string {
  return window.location.origin + "/";
}

function AuthPage() {
  const navigate = useNavigate();
  const { error: redirectError } = Route.useSearch();
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [magic, setMagic] = useState<MagicLinkState>({ kind: "idle" });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/", replace: true });
    });
  }, [navigate]);

  async function signInWithGoogle() {
    setGoogleBusy(true);
    setGoogleError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectUrl() },
    });
    // On success the browser navigates away to Google; only errors land here.
    if (error) {
      setGoogleError(error.message || "Google sign-in failed");
      setGoogleBusy(false);
    }
  }

  async function sendMagicLink(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const target = email.trim();
    if (!target) return;
    setMagic({ kind: "sending" });
    const { error } = await supabase.auth.signInWithOtp({
      email: target,
      options: { emailRedirectTo: redirectUrl(), shouldCreateUser: true },
    });
    if (error) {
      setMagic({ kind: "error", message: error.message || "Could not send the sign-in link" });
      return;
    }
    setMagic({ kind: "sent", email: target });
  }

  const sending = magic.kind === "sending";

  return (
    <div className="min-h-screen flex items-center justify-center bg-dota-bg px-4">
      <div className="w-full max-w-sm bg-dota-panel/60 border border-dota-border rounded-lg p-8 flex flex-col items-center gap-6 text-center">
        <div>
          <h1 className="font-display text-3xl text-dota-gold tracking-widest">Grit</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to forge your hero. Your progress is saved to your account.
          </p>
        </div>

        {redirectError ? (
          <p role="alert" className="text-xs text-destructive">
            {authErrorMessage(redirectError)}
          </p>
        ) : null}

        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={googleBusy}
          className="w-full px-4 py-3 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded disabled:opacity-50"
        >
          {googleBusy ? "Opening Google…" : "Continue with Google"}
        </button>
        {googleError ? (
          <p role="alert" className="text-xs text-destructive">
            {googleError}
          </p>
        ) : null}

        <div className="w-full flex items-center gap-3 text-[10px] uppercase tracking-widest text-muted-foreground">
          <span className="h-px flex-1 bg-dota-border" />
          or
          <span className="h-px flex-1 bg-dota-border" />
        </div>

        {magic.kind === "sent" ? (
          <div role="status" className="w-full flex flex-col gap-3">
            <p className="text-sm text-foreground">
              Check your inbox. We sent a sign-in link to{" "}
              <span className="text-dota-gold">{magic.email}</span>.
            </p>
            <p className="text-xs text-muted-foreground">
              Open it in this browser to finish signing in.
            </p>
            <button
              type="button"
              onClick={() => setMagic({ kind: "idle" })}
              className="text-xs uppercase tracking-widest font-display text-muted-foreground hover:text-dota-gold"
            >
              Use a different email
            </button>
          </div>
        ) : (
          <form onSubmit={sendMagicLink} className="w-full flex flex-col gap-3">
            <label htmlFor="auth-email" className="sr-only">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={sending}
              className="w-full px-3 py-2 text-sm bg-dota-bg/60 border border-dota-border rounded text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-dota-gold/60 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={sending || !email.trim()}
              className="w-full px-4 py-3 text-xs uppercase tracking-widest font-display border border-dota-border hover:border-dota-gold/50 text-foreground rounded disabled:opacity-50"
            >
              {sending ? "Sending link…" : "Email me a sign-in link"}
            </button>
            {magic.kind === "error" ? (
              <p role="alert" className="text-xs text-destructive">
                {magic.message}
              </p>
            ) : null}
          </form>
        )}

        <p className="text-[11px] text-muted-foreground">
          By continuing, you agree to the{" "}
          <Link to="/terms" className="underline hover:text-dota-gold">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link to="/privacy" className="underline hover:text-dota-gold">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
