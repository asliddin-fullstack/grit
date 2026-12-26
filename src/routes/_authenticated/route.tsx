import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { connectCloud } from "@/lib/grit/store";
import { startRollover } from "@/lib/grit/rollover";
import { startScheduler } from "@/lib/grit/scheduler";
import { startIntegrationSync } from "@/lib/integrations/sync";
import { BeginnerTour } from "@/components/grit/BeginnerTour";
import { tNow } from "@/lib/i18n";
import type { User } from "@supabase/supabase-js";

// The user the auth server confirmed for this session. beforeLoad runs on every page switch, so
// after the first check it only reads the local session: no network round trip per click.
let verified: User | null = null;
if (typeof window !== "undefined") {
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") verified = null;
  });
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // getSession() waits for the client to finish initialising, which includes the PKCE
    // `?code=` exchange after an OAuth / magic-link redirect. Only then is it safe to decide
    // the visitor is signed out.
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      const params = new URLSearchParams(window.location.search);
      // Forward only an error *code*; /auth maps it to a fixed message and never renders it.
      const authError =
        params.get("error_code") ??
        params.get("error") ??
        (params.has("code") ? "link_invalid" : null);
      throw redirect({ to: "/auth", search: authError ? { error: authError } : {} });
    }
    // Drop the one-time auth params from the router's view of the URL.
    const search = location.search as Record<string, unknown>;
    if ("code" in search) throw redirect({ to: "/", replace: true });

    if (verified?.id === sessionData.session.user.id) return { user: verified };

    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: {} });
    await connectCloud(data.user.id);
    verified = data.user;
    // Daily rollover, snapshots and trophy checks must run on the loaded hero, never on the
    // empty placeholder state that exists before the cloud copy arrives.
    startRollover();
    startScheduler();
    // Workouts from connected apps are rewarded on the loaded hero too.
    startIntegrationSync();
    return { user: data.user };
  },
  // A skeleton of the dashboard while the hero loads, so the page doesn't jump when it arrives.
  pendingComponent: () => (
    <div
      role="status"
      aria-busy="true"
      className="p-4 sm:p-6 lg:p-10 flex flex-col gap-8 max-w-6xl motion-safe:animate-pulse"
    >
      <span className="sr-only">{tNow("app.loading")}</span>
      <div className="flex items-center gap-5">
        <div className="size-20 sm:size-28 rounded-lg bg-stone-800/70" />
        <div className="flex-1 flex flex-col gap-3 max-w-xl">
          <div className="h-7 w-48 rounded bg-stone-800/70" />
          <div className="h-2 w-full rounded-full bg-stone-800/60" />
          <div className="h-4 w-32 rounded bg-stone-800/50" />
        </div>
        <div className="hidden md:block size-48 rounded-full bg-stone-800/40 ml-auto" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 flex flex-col gap-2">
          <div className="h-6 w-24 rounded bg-stone-800/70 mb-2" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-10 rounded border border-grit-border/60 bg-stone-900/50" />
          ))}
        </div>
        <div className="lg:col-span-5 h-32 rounded border border-grit-border/60 bg-stone-900/50" />
      </div>
    </div>
  ),
  component: () => (
    <>
      <Outlet />
      <BeginnerTour />
    </>
  ),
});
