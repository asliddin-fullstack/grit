import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { connectCloud } from "@/lib/aegis/store";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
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
