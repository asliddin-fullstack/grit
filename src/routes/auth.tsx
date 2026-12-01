import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign in — AEGIS.OS" },
      { name: "description", content: "Sign in to AEGIS.OS to sync your hero across devices." },
      { property: "og:title", content: "Sign in — AEGIS.OS" },
      {
        property: "og:description",
        content: "Sign in to AEGIS.OS to sync your hero across devices.",
      },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/", replace: true });
    });
  }, [navigate]);

  async function signIn() {
    setBusy(true);
    setError(null);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      setError(result.error.message ?? "Sign-in failed");
      setBusy(false);
      return;
    }
    if (result.redirected) return;
    navigate({ to: "/", replace: true });
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-dota-bg px-4">
      <div className="w-full max-w-sm bg-dota-panel/60 border border-dota-border rounded-lg p-8 flex flex-col items-center gap-6 text-center">
        <div>
          <h1 className="font-display text-3xl text-dota-gold tracking-widest">AEGIS.OS</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to forge your hero. Your progress is saved to your account.
          </p>
        </div>
        <button
          onClick={signIn}
          disabled={busy}
          className="w-full px-4 py-3 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded disabled:opacity-50"
        >
          {busy ? "Opening Google…" : "Continue with Google"}
        </button>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </div>
    </div>
  );
}
