import { createFileRoute, redirect } from "@tanstack/react-router";
import { openDialog } from "@/lib/aegis/ui-events";

// The focus timer is a dialog now; old links and bookmarks land on the dashboard with it open.
export const Route = createFileRoute("/_authenticated/timer")({
  beforeLoad: () => {
    openDialog("timer");
    throw redirect({ to: "/" });
  },
});
