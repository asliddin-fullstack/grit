import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { connectCloud } from "@/lib/grit/store";
import { startRollover } from "@/lib/grit/rollover";
import { startScheduler } from "@/lib/grit/scheduler";
import { startIntegrationSync } from "@/lib/integrations/sync";
import { BeginnerTour } from "@/components/grit/BeginnerTour";
import { tNow } from "@/lib/i18n";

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

    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: {} });
    await connectCloud(data.user.id);
    // Daily rollover, snapshots and trophy checks must run on the loaded hero, never on the
    // empty placeholder state that exists before the cloud copy arrives.
    startRollover();
    startScheduler();
    // Workouts from connected apps are rewarded on the loaded hero too.
    startIntegrationSync();
    return { user: data.user };
  },
  pendingComponent: () => (
    <div className="min-h-[60vh] flex items-center justify-center text-xs uppercase tracking-widest text-muted-foreground font-display">
      {tNow("app.loading")}
    </div>
  ),
  component: () => (
    <>
      <Outlet />
      <BeginnerTour />
    </>
  ),
});
