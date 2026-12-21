import { useEffect, useState } from "react";
import { House, ListChecks, Menu, ScrollText, Timer } from "lucide-react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { aegis, formatElapsed, onTrophyUnlocked, useAegis } from "@/lib/aegis/store";
import { ATTR_META } from "@/lib/aegis/types";
import { Modal } from "./Modal";
import { SyncIndicator } from "./SyncIndicator";
import { CommandPalette } from "./CommandPalette";
import { useShortcuts } from "@/hooks/use-shortcuts";
import { openDialog } from "@/lib/aegis/ui-events";
import type { MessageKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/react";
import { LanguageSwitch } from "./LanguageSwitch";

const nav: Array<{ to: string; label: MessageKey }> = [
  { to: "/", label: "nav.dashboard" },
  { to: "/quests", label: "nav.quests" },
  { to: "/habits", label: "nav.habits" },
  { to: "/library", label: "nav.library" },
  { to: "/shop", label: "nav.shop" },
  { to: "/timer", label: "nav.timer" },
  { to: "/trophies", label: "nav.trophies" },
];

const bottomNav: Array<{
  to: "/" | "/habits" | "/quests" | "/timer";
  label: MessageKey;
  Icon: typeof House;
}> = [
  { to: "/", label: "navShort.home", Icon: House },
  { to: "/habits", label: "navShort.habits", Icon: ListChecks },
  { to: "/quests", label: "navShort.quests", Icon: ScrollText },
  { to: "/timer", label: "navShort.timer", Icon: Timer },
];

export function SideRail() {
  const state = useAegis();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [now, setNow] = useState(() => Date.now());
  const [trophyQueue, setTrophyQueue] = useState<string[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const navigate = useNavigate();
  const { t } = useT();

  useEffect(() => {
    if (!state.timer) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state.timer]);

  useEffect(() => {
    return onTrophyUnlocked((title) => {
      setTrophyQueue((q) => [...q, title]);
    });
  }, []);

  // Show queued trophy toasts one at a time.
  const trophyToast = trophyQueue[0] ?? null;
  useEffect(() => {
    if (!trophyToast) return;
    const id = window.setTimeout(() => setTrophyQueue((q) => q.slice(1)), 4000);
    return () => window.clearTimeout(id);
  }, [trophyToast, trophyQueue]);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  useShortcuts({
    newHabit: () => {
      navigate({ to: "/habits" });
      // Delivered once the destination page has mounted (see ui-events).
      openDialog("habit");
    },
    newQuest: () => {
      navigate({ to: "/quests" });
      openDialog("quest");
    },
    newTome: () => {
      navigate({ to: "/library" });
      openDialog("tome");
    },
    palette: () => setPaletteOpen(true),
  });

  const elapsed = state.timer ? now - state.timer.startedAt : 0;
  const attrColor = state.timer ? ATTR_META[state.timer.attribute].color : "var(--dota-gold)";

  const railContent = (
    <>
      <div className="mb-2">
        <Link to="/" className="block">
          <h1 className="font-display text-2xl font-bold tracking-widest text-dota-gold">Grit</h1>
          <p className="text-[10px] uppercase tracking-[0.3em] text-stone-400 mt-1">
            {t("app.tagline")}
          </p>
        </Link>
        <div className="mt-2 flex items-center justify-between gap-2">
          <SyncIndicator />
          <LanguageSwitch />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        {nav.map((item) => {
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex items-center gap-3 px-3 py-2.5 min-h-11 border border-transparent rounded transition-all text-sm group ${
                active
                  ? "bg-dota-panel border-dota-gold/40 text-dota-gold"
                  : "bg-dota-panel/40 hover:bg-dota-panel hover:border-dota-gold/30"
              }`}
            >
              <div
                className={`w-2 h-2 shrink-0 rounded-full ${
                  active ? "bg-dota-gold shadow-[0_0_8px_#C2A676]" : "bg-stone-700"
                }`}
              />
              <span
                className={`font-display tracking-wider text-xs flex-1 min-w-0 truncate ${
                  active ? "" : "group-hover:text-dota-gold"
                }`}
              >
                {t(item.label).toUpperCase()}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="mt-auto flex flex-col gap-3">
        <div
          className="p-4 bg-dota-panel/40 border border-dota-border rounded-lg"
          style={{ boxShadow: state.timer ? `0 0 24px -10px ${attrColor}` : undefined }}
        >
          <div className="flex justify-between items-center mb-2 gap-2">
            <span className="text-[10px] font-bold text-stone-400 tracking-tighter uppercase">
              {t("nav.timer")}
            </span>
            <span
              className="text-xs font-mono tabular-nums"
              style={{ color: state.timer ? attrColor : "var(--muted-foreground)" }}
            >
              {state.timer ? formatElapsed(elapsed) : "—:—"}
            </span>
          </div>
          <div className="h-1 bg-stone-800 rounded-full overflow-hidden">
            <div
              className="h-full transition-all"
              style={{
                width: state.timer ? `${((elapsed / 60000) % 60) * (100 / 60)}%` : "0%",
                background: attrColor,
                boxShadow: state.timer ? `0 0 8px ${attrColor}` : undefined,
              }}
            />
          </div>
          <p className="text-[10px] text-stone-400 mt-2 uppercase tracking-wider truncate">
            {state.timer
              ? t("rail.trackingAttr", { attr: ATTR_META[state.timer.attribute].full })
              : t("rail.noSession")}
          </p>
          {state.timer ? (
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => aegis.stopTimer()}
                className="flex-1 text-[10px] uppercase tracking-widest py-2 bg-dota-gold/10 hover:bg-dota-gold/20 border border-dota-gold/40 text-dota-gold rounded transition-colors"
              >
                {t("rail.stop")}
              </button>
              <button
                onClick={() => aegis.cancelTimer()}
                aria-label={t("rail.cancel")}
                className="text-[10px] uppercase tracking-widest py-2 px-3 bg-stone-800 hover:bg-stone-700 text-stone-400 rounded transition-colors"
              >
                ✕
              </button>
            </div>
          ) : (
            <Link
              to="/timer"
              className="mt-3 block text-center text-[10px] uppercase tracking-widest py-2 bg-dota-panel hover:bg-dota-panel-light border border-dota-border rounded transition-colors"
            >
              {t("rail.start")}
            </Link>
          )}
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop rail */}
      <nav className="hidden lg:flex w-60 shrink-0 flex-col gap-4 p-5 border-r border-dota-border bg-dota-bg/40 sticky top-0 h-screen overflow-y-auto">
        {railContent}
      </nav>

      {/* Mobile / tablet top bar */}
      <header className="lg:hidden fixed inset-x-0 top-0 z-40 h-14 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 border-b border-dota-border bg-dota-bg/95 backdrop-blur">
        <Link to="/" className="min-w-0">
          <span className="block truncate font-display text-lg font-bold tracking-widest text-dota-gold">
            Grit
          </span>
        </Link>
        <div className="shrink-0 flex items-center gap-2">
          <SyncIndicator compact />
          <LanguageSwitch />
          <Link
            to="/timer"
            className="shrink-0 flex items-center gap-2 rounded-full border border-dota-border bg-dota-panel/60 px-3 h-9"
            style={{ borderColor: state.timer ? attrColor : undefined }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: state.timer ? attrColor : "var(--muted-foreground)" }}
            />
            <span
              className="font-mono text-xs tabular-nums"
              style={{ color: state.timer ? attrColor : "var(--muted-foreground)" }}
            >
              {state.timer ? formatElapsed(elapsed) : "—:—"}
            </span>
          </Link>
        </div>
      </header>

      {/* Phone / tablet bottom bar: the main pages one tap away; More opens the full menu. */}
      <nav
        aria-label={t("nav.main")}
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-dota-border bg-dota-bg/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      >
        {bottomNav.map(({ to, label, Icon }) => {
          const active = pathname === to;
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 min-h-14 text-[10px] tracking-wide transition-colors ${
                active ? "text-dota-gold" : "text-stone-400 hover:text-stone-200"
              }`}
            >
              <Icon className="size-5" aria-hidden />
              <span className="max-w-full truncate px-1">{t(label)}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-haspopup="dialog"
          className="flex flex-col items-center justify-center gap-1 min-h-14 text-[10px] tracking-wide text-stone-400 hover:text-stone-200"
        >
          <Menu className="size-5" aria-hidden />
          <span>{t("navShort.more")}</span>
        </button>
      </nav>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <Modal
          open
          onClose={() => setDrawerOpen(false)}
          label={t("nav.menu")}
          overlayClassName="lg:hidden fixed inset-0 z-50 flex bg-black/70 animate-in fade-in"
          className="relative flex w-[82vw] max-w-xs flex-col gap-4 overflow-y-auto border-r border-dota-border bg-dota-bg p-5 outline-none animate-in slide-in-from-left"
        >
          <div className="flex flex-1 flex-col gap-4">
            <button
              onClick={() => setDrawerOpen(false)}
              aria-label={t("nav.close")}
              className="absolute right-3 top-3 h-9 w-9 grid place-items-center rounded border border-dota-border text-stone-400"
            >
              ✕
            </button>
            {railContent}
          </div>
        </Modal>
      ) : null}

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

      {trophyToast ? (
        <div className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:right-auto sm:left-6 z-50 bg-dota-panel border-2 border-dota-gold/70 text-dota-gold px-4 py-3 rounded shadow-[0_0_30px_-5px_#C2A676] text-sm font-display uppercase tracking-wider animate-in fade-in slide-in-from-bottom-3">
          {t("trophy.toast", { name: trophyToast })}
        </div>
      ) : null}
    </>
  );
}
