import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { SideRail } from "../components/grit/SideRail";
import { disconnectCloud, useGrit } from "../lib/grit/store";
import { supabase } from "../integrations/supabase/client";
import { useLangSync, useT } from "../lib/i18n/react";
import { registerServiceWorker, syncReminderLang } from "../lib/push";
import { LevelUpOverlay } from "../components/grit/LevelUpOverlay";
import { fontOrDefault, themeOrDefault } from "../lib/grit/types";

function NotFoundComponent() {
  const { t } = useT();
  return (
    <div className="flex min-h-screen items-center justify-center bg-grit-bg px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-display text-grit-gold">404</h1>
        <h2 className="mt-4 text-xl font-display text-foreground">{t("nf.title")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("nf.body")}</p>
        <a
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-md bg-grit-gold/10 border border-grit-gold/40 text-grit-gold px-4 py-2 text-sm font-display tracking-widest uppercase hover:bg-grit-gold/20"
        >
          {t("nf.home")}
        </a>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const { t } = useT();
  const err = error instanceof Error ? error : new Error(String(error));
  useEffect(() => {
    console.error("[Grit] Unhandled route error", err);
  }, [err]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-grit-bg px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-display text-foreground">{t("err.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{err.message}</p>
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-6 inline-flex rounded-md bg-grit-gold/10 border border-grit-gold/40 text-grit-gold px-4 py-2 text-sm font-display uppercase tracking-widest hover:bg-grit-gold/20"
        >
          {t("err.retry")}
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Grit — Build habits that stick" },
      {
        name: "description",
        content: "A gamified life-management RPG. Level up your real-world hero.",
      },
      { name: "theme-color", content: "#c2a676" },
      { property: "og:title", content: "Grit — Build habits that stick" },
      { name: "twitter:title", content: "Grit — Build habits that stick" },
      {
        property: "og:description",
        content: "A gamified life-management RPG. Level up your real-world hero.",
      },
      {
        name: "twitter:description",
        content: "A gamified life-management RPG. Level up your real-world hero.",
      },
      { name: "twitter:card", content: "summary" },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", href: "/manifest-icon-192.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/manifest-icon-192.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700&family=Inter:wght@400;500;600;700&family=Cormorant+Garamond:wght@600;700&family=Playfair+Display:wght@500;600;700&family=Manrope:wght@400;500;600;700&family=Share+Tech+Mono&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

const PUBLIC_PAGES = new Set(["/auth", "/privacy", "/terms"]);

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const state = useGrit();
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Public pages render without the app shell (side rail / mobile header).
  const bare = PUBLIC_PAGES.has(pathname);

  useEffect(() => {
    document.documentElement.dataset.theme = themeOrDefault(state.settings.theme);
    document.documentElement.dataset.font = fontOrDefault(state.settings.font);
  }, [state.settings.theme, state.settings.font]);

  useLangSync();

  // Service worker: installable app + daily reminders. Keep the reminder text in the app's language.
  useEffect(() => registerServiceWorker(), []);
  const { lang } = useT();
  useEffect(() => {
    void syncReminderLang(lang);
  }, [lang]);

  // React to sign-in/sign-out without a page reload.
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        disconnectCloud();
        router.navigate({ to: "/auth", replace: true });
      } else if (event === "SIGNED_IN") {
        router.invalidate();
      }
    });
    return () => subscription.unsubscribe();
  }, [router]);

  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen flex bg-grit-bg text-foreground">
        {bare ? null : <SideRail />}
        <main
          className={`flex-1 min-w-0 [&>*]:mx-auto [&>*]:w-full ${bare ? "" : "pt-14 pb-36 lg:pt-0 lg:pb-0"}`}
        >
          <Outlet />
        </main>
      </div>
      <Toaster theme="dark" position="bottom-right" richColors mobileOffset={{ bottom: 80 }} />
      <LevelUpOverlay />
    </QueryClientProvider>
  );
}
