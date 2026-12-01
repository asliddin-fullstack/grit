import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { connectCloud } from "@/lib/aegis/store";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // getSession() waits for the client to finish initialising, which includes the PKCE
    // `?code=` exchange after an OAuth / magic-link redirect. Only then is it safe to decide
    // the visitor is signed out.
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      const params = new URLSearchParams(window.location.search);
      const authError =
        params.get("error_description") ??
        params.get("error") ??
        (params.has("code")
          ? "This sign-in link has expired or was opened in a different browser. Request a new one."
          : null);
      throw redirect({ to: "/auth", search: authError ? { error: authError } : {} });
    }
    // Drop the one-time auth params from the router's view of the URL.
    const search = location.search as Record<string, unknown>;
    if ("code" in search) throw redirect({ to: "/", replace: true });

    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: {} });
    await connectCloud(data.user.id);
    return { user: data.user };
  },
  pendingComponent: () => (
    <div className="min-h-[60vh] flex items-center justify-center text-xs uppercase tracking-widest text-muted-foreground font-display">
      Loading your hero…
    </div>
  ),
  component: () => <Outlet />,
});
