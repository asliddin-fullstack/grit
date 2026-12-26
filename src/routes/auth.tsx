import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { LANGS, setLocalLang, type MessageKey } from "@/lib/i18n";
import { fill, useT } from "@/lib/i18n/react";

type AuthSearch = { error?: string };

// Known Supabase / OAuth error codes → fixed copy. The raw query value is never rendered.
const AUTH_ERROR_MESSAGES: Record<string, MessageKey> = {
  link_invalid: "auth.err.linkExpired",
  otp_expired: "auth.err.linkExpired",
  flow_state_expired: "auth.err.linkExpired",
  flow_state_not_found: "auth.err.linkExpired",
  bad_code_verifier: "auth.err.linkExpired",
  access_denied: "auth.err.cancelled",
  signup_disabled: "auth.err.signupDisabled",
  email_not_confirmed: "auth.err.confirmEmail",
  user_banned: "auth.err.banned",
};

function authErrorKey(code: string): MessageKey {
  return Object.prototype.hasOwnProperty.call(AUTH_ERROR_MESSAGES, code)
    ? AUTH_ERROR_MESSAGES[code]
    : "auth.err.generic";
}

type MagicLinkState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; email: string }
  | { kind: "error"; message: string };

export const Route = createFileRoute("/auth")({
  // Rendered on the server so the form shows before the app bundle has downloaded.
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
  // The page is drawn on the server; until the app's code runs, its buttons would do nothing
  // (and the form would submit natively), so they wait for that.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [magic, setMagic] = useState<MagicLinkState>({ kind: "idle" });
  const { t, lang } = useT();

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
      setGoogleError(error.message || t("auth.err.google"));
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
      setMagic({ kind: "error", message: error.message || t("auth.err.send") });
      return;
    }
    setMagic({ kind: "sent", email: target });
  }

  const sending = magic.kind === "sending";

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-grit-bg px-4 py-8">
      <div role="radiogroup" aria-label={t("lang.choose")} className="flex gap-1">
        {LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            role="radio"
            aria-checked={lang === l.code}
            aria-label={l.label}
            disabled={!ready}
            onClick={() => setLocalLang(l.code)}
            className={`min-w-11 min-h-9 px-2 text-xs tracking-widest rounded border transition-colors ${
              lang === l.code
                ? "border-grit-gold/60 text-grit-gold bg-grit-gold/10"
                : "border-grit-border text-stone-400 hover:text-grit-gold"
            }`}
          >
            {l.short}
          </button>
        ))}
      </div>
      <div className="w-full max-w-sm bg-grit-panel/60 border border-grit-border rounded-lg p-8 flex flex-col items-center gap-6 text-center">
        <div>
          <h1 className="font-display text-3xl text-grit-gold tracking-widest">Grit</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("auth.subtitle")}</p>
        </div>

        {redirectError ? (
          <p role="alert" className="text-xs text-destructive">
            {t(authErrorKey(redirectError))}
          </p>
        ) : null}

        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={!ready || googleBusy}
          className="w-full px-4 py-3 text-xs uppercase tracking-widest font-display bg-grit-gold/15 hover:bg-grit-gold/25 border border-grit-gold/50 text-grit-gold rounded disabled:opacity-50"
        >
          {googleBusy ? t("auth.googleBusy") : t("auth.google")}
        </button>
        {googleError ? (
          <p role="alert" className="text-xs text-destructive">
            {googleError}
          </p>
        ) : null}

        <div className="w-full flex items-center gap-3 text-[11px] uppercase tracking-widest text-muted-foreground">
          <span className="h-px flex-1 bg-grit-border" />
          {t("auth.or")}
          <span className="h-px flex-1 bg-grit-border" />
        </div>

        {magic.kind === "sent" ? (
          <div role="status" className="w-full flex flex-col gap-3">
            <p className="text-sm text-foreground">
              {fill(t("auth.sent"), {
                email: <span className="text-grit-gold">{magic.email}</span>,
              })}
            </p>
            <p className="text-xs text-muted-foreground">{t("auth.openHere")}</p>
            <button
              type="button"
              onClick={() => setMagic({ kind: "idle" })}
              className="text-xs uppercase tracking-widest font-display text-muted-foreground hover:text-grit-gold"
            >
              {t("auth.otherEmail")}
            </button>
          </div>
        ) : (
          <form onSubmit={sendMagicLink} className="w-full flex flex-col gap-3">
            <label htmlFor="auth-email" className="sr-only">
              {t("auth.emailLabel")}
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
              readOnly={!ready}
              className="w-full px-3 py-2 text-sm bg-grit-bg/60 border border-grit-border rounded text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-grit-gold/60 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!ready || sending || !email.trim()}
              className="w-full px-4 py-3 text-xs uppercase tracking-widest font-display border border-grit-border hover:border-grit-gold/50 text-foreground rounded disabled:opacity-50"
            >
              {sending ? t("auth.sending") : t("auth.sendLink")}
            </button>
            {magic.kind === "error" ? (
              <p role="alert" className="text-xs text-destructive">
                {magic.message}
              </p>
            ) : null}
          </form>
        )}

        <p className="text-[11px] text-muted-foreground">
          {fill(t("auth.agree"), {
            terms: (
              <Link to="/terms" className="underline hover:text-grit-gold">
                {t("auth.terms")}
              </Link>
            ),
            privacy: (
              <Link to="/privacy" className="underline hover:text-grit-gold">
                {t("auth.privacy")}
              </Link>
            ),
          })}
        </p>
      </div>
    </div>
  );
}
