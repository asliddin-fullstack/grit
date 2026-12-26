import { lazy, Suspense, useEffect, useState } from "react";
import {
  BookOpen,
  CalendarCheck,
  House,
  ListChecks,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ScrollText,
  Settings,
  Store,
  Timer,
  Trophy,
} from "lucide-react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { grit, formatElapsed, onTrophyUnlocked, useGrit } from "@/lib/grit/store";
import { ATTR_META } from "@/lib/grit/types";
import { Modal } from "./Modal";
import { SyncIndicator } from "./SyncIndicator";
import { useShortcuts } from "@/hooks/use-shortcuts";
import { onOpenDialog, openDialog } from "@/lib/grit/ui-events";
import type { MessageKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/react";
import { RowMenu } from "./RowMenu";

const nav: Array<{ to: string; label: MessageKey; Icon: typeof House }> = [
  { to: "/", label: "nav.dashboard", Icon: House },
  { to: "/quests", label: "nav.quests", Icon: ScrollText },
  { to: "/habits", label: "nav.habits", Icon: ListChecks },
  { to: "/review", label: "nav.review", Icon: CalendarCheck },
  { to: "/library", label: "nav.library", Icon: BookOpen },
  { to: "/shop", label: "nav.shop", Icon: Store },
  { to: "/trophies", label: "nav.trophies", Icon: Trophy },
];

const bottomNav: Array<{ to: "/" | "/habits" | "/quests"; label: MessageKey; Icon: typeof House }> =
  [
    { to: "/", label: "navShort.home", Icon: House },
    { to: "/habits", label: "navShort.habits", Icon: ListChecks },
    { to: "/quests", label: "navShort.quests", Icon: ScrollText },
  ];

const RAIL_KEY = "grit.rail";

/** Desktop rail width: "full" shows labels and the tagline, "compact" shows icons only. */
function useRailCompact(): [boolean, (v: boolean) => void] {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    setCompact(localStorage.getItem(RAIL_KEY) === "compact");
  }, []);
  return [
    compact,
    (v) => {
      setCompact(v);
      localStorage.setItem(RAIL_KEY, v ? "compact" : "full");
    },
  ];
}

// The dialogs load on first use (and quietly once the page is idle), so they stay out of the
// first download every page shares.
const loadSettings = () => import("./SettingsDialog");
const loadTimer = () => import("./TimerDialog");
const loadPalette = () => import("./CommandPalette");
const SettingsDialog = lazy(() => loadSettings().then((m) => ({ default: m.SettingsDialog })));
const TimerDialog = lazy(() => loadTimer().then((m) => ({ default: m.TimerDialog })));
const CommandPalette = lazy(() => loadPalette().then((m) => ({ default: m.CommandPalette })));

export function SideRail() {
  const state = useGrit();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [now, setNow] = useState(() => Date.now());
  const [trophyQueue, setTrophyQueue] = useState<string[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [compact, setCompact] = useRailCompact();
  const navigate = useNavigate();
  const { t } = useT();

  useEffect(() => onOpenDialog("timer", () => setTimerOpen(true)), []);
  useEffect(() => {
    const warm = () => {
      void loadSettings();
      void loadTimer();
      void loadPalette();
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(warm);
    else setTimeout(warm, 1500);
  }, []);

  useEffect(() => {
    if (!state.timer) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state.timer]);

  useEffect(() => onOpenDialog("settings", () => setSettingsOpen(true)), []);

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

  function quickAdd(to: "/habits" | "/quests" | "/library", kind: "habit" | "quest" | "tome") {
    navigate({ to });
    openDialog(kind);
  }

  const elapsed = state.timer ? now - state.timer.startedAt : 0;
  const attrColor = state.timer ? ATTR_META[state.timer.attribute].color : "var(--grit-gold)";
  const timerText = state.timer ? formatElapsed(elapsed) : "—:—";

  const railContent = (small: boolean) => (
    <>
      <div className={small ? "flex flex-col items-center gap-3" : "mb-1"}>
        <Link to="/" className="block min-w-0" aria-label={small ? "Grit" : undefined}>
          {small ? (
            <span className="font-display text-2xl font-bold text-grit-gold">G</span>
          ) : (
            <>
              <h1 className="font-display text-2xl font-bold tracking-widest text-grit-gold">
                Grit
              </h1>
              <p className="mt-1 truncate whitespace-nowrap text-[13px] text-stone-300">
                {t("app.tagline")}
              </p>
            </>
          )}
        </Link>
        <div
          className={
            small
              ? "flex flex-col items-center gap-2"
              : "mt-3 flex items-center justify-between gap-2"
          }
        >
          <SyncIndicator compact={small} />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        {nav.map(({ to, label, Icon }) => {
          const active = pathname === to;
          return (
            <Link
              key={to}
              to={to}
              aria-label={small ? t(label) : undefined}
              title={small ? t(label) : undefined}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 min-h-11 rounded border text-sm transition-colors ${
                small ? "justify-center px-0" : "px-3"
              } ${
                active
                  ? "bg-grit-panel border-grit-gold/40 text-grit-gold"
                  : "border-transparent text-stone-300 hover:bg-grit-panel hover:text-grit-gold"
              }`}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {small ? null : <span className="min-w-0 flex-1 truncate">{t(label)}</span>}
            </Link>
          );
        })}
      </div>

      <div className="mt-auto flex flex-col gap-1">
        <button
          type="button"
          onClick={() => openDialog("timer")}
          aria-label={t("rail.timerOpen")}
          title={t("rail.timerOpen")}
          className={`flex items-center gap-3 min-h-11 rounded border text-sm transition-colors hover:bg-grit-panel ${
            small ? "justify-center px-0" : "px-3"
          } ${state.timer ? "border-current" : "border-grit-border text-stone-300 hover:text-grit-gold"}`}
          style={state.timer ? { color: attrColor } : undefined}
        >
          <Timer className="size-4 shrink-0" aria-hidden />
          {small ? null : (
            <>
              <span className="flex-1 truncate text-left">
                {state.timer ? ATTR_META[state.timer.attribute].full : t("rail.timerIdle")}
              </span>
              <span className="font-mono text-xs tabular-nums">{timerText}</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          aria-label={t("settings.title")}
          title={t("settings.title")}
          className={`flex items-center gap-3 min-h-11 rounded border border-transparent text-sm text-stone-300 transition-colors hover:bg-grit-panel hover:text-grit-gold ${
            small ? "justify-center px-0" : "px-3"
          }`}
        >
          <Settings className="size-4 shrink-0" aria-hidden />
          {small ? null : <span className="flex-1 text-left">{t("settings.title")}</span>}
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop rail */}
      <nav
        aria-label={t("nav.menu")}
        className={`hidden lg:flex shrink-0 flex-col gap-5 border-r border-grit-border bg-grit-bg/40 sticky top-0 h-screen overflow-y-auto transition-[width] ${
          compact ? "w-[4.5rem] px-2 py-5" : "w-60 p-5"
        }`}
      >
        {railContent(compact)}
        <button
          type="button"
          onClick={() => setCompact(!compact)}
          aria-label={compact ? t("rail.expand") : t("rail.collapse")}
          title={compact ? t("rail.expand") : t("rail.collapse")}
          className={`flex items-center gap-3 min-h-9 rounded text-sm text-stone-500 hover:text-grit-gold ${
            compact ? "justify-center" : "px-3"
          }`}
        >
          {compact ? (
            <PanelLeftOpen className="size-4" aria-hidden />
          ) : (
            <>
              <PanelLeftClose className="size-4 shrink-0" aria-hidden />
              <span>{t("rail.collapse")}</span>
            </>
          )}
        </button>
      </nav>

      {/* Mobile / tablet top bar */}
      <header className="lg:hidden fixed inset-x-0 top-0 z-40 h-14 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 border-b border-grit-border bg-grit-bg/95 backdrop-blur">
        <Link to="/" className="min-w-0">
          <span className="block truncate font-display text-lg font-bold tracking-widest text-grit-gold">
            Grit
          </span>
        </Link>
        <div className="shrink-0 flex items-center gap-2">
          <SyncIndicator compact />
          <button
            type="button"
            onClick={() => openDialog("timer")}
            aria-label={t("rail.timerOpen")}
            className="shrink-0 flex items-center gap-2 rounded-full border border-grit-border bg-grit-panel/60 px-3 h-9"
            style={{ borderColor: state.timer ? attrColor : undefined }}
          >
            <Timer
              className="size-3.5"
              aria-hidden
              style={{ color: state.timer ? attrColor : "var(--muted-foreground)" }}
            />
            <span
              className="font-mono text-xs tabular-nums"
              style={{ color: state.timer ? attrColor : "var(--muted-foreground)" }}
            >
              {timerText}
            </span>
          </button>
        </div>
      </header>

      {/* Phone / tablet bottom bar: the main pages one tap away; More opens the full menu. */}
      <nav
        aria-label={t("nav.main")}
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-grit-border bg-grit-bg/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      >
        {bottomNav.map(({ to, label, Icon }) => {
          const active = pathname === to;
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 min-h-14 text-[11px] transition-colors ${
                active ? "text-grit-gold" : "text-stone-400 hover:text-stone-200"
              }`}
            >
              <Icon className="size-5" aria-hidden />
              <span className="max-w-full truncate px-1">{t(label)}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => openDialog("timer")}
          className="flex flex-col items-center justify-center gap-1 min-h-14 text-[11px] text-stone-400 hover:text-stone-200"
          style={state.timer ? { color: attrColor } : undefined}
        >
          <Timer className="size-5" aria-hidden />
          <span className="max-w-full truncate px-1 tabular-nums">
            {state.timer ? timerText : t("navShort.timer")}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-haspopup="dialog"
          className="flex flex-col items-center justify-center gap-1 min-h-14 text-[11px] text-stone-400 hover:text-stone-200"
        >
          <Menu className="size-5" aria-hidden />
          <span>{t("navShort.more")}</span>
        </button>
      </nav>

      {/* Phone quick add: one tap to a new habit, quest or book from any page. */}
      <div className="lg:hidden fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40">
        <RowMenu
          label={t("quick.add")}
          trigger={<Plus className="size-6" aria-hidden />}
          triggerClassName="grid size-14 place-items-center rounded-full border border-grit-gold/60 bg-grit-panel text-grit-gold shadow-[0_6px_24px_-6px_rgba(0,0,0,0.8)] hover:bg-grit-gold/15"
          items={[
            { label: t("quick.habit"), onSelect: () => quickAdd("/habits", "habit") },
            { label: t("quick.quest"), onSelect: () => quickAdd("/quests", "quest") },
            { label: t("quick.book"), onSelect: () => quickAdd("/library", "tome") },
          ]}
        />
      </div>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <Modal
          open
          onClose={() => setDrawerOpen(false)}
          label={t("nav.menu")}
          overlayClassName="lg:hidden fixed inset-0 z-50 flex bg-black/70 animate-in fade-in"
          className="relative flex w-[82vw] max-w-xs flex-col gap-4 overflow-y-auto border-r border-grit-border bg-grit-bg p-5 outline-none animate-in slide-in-from-left"
        >
          <div className="flex flex-1 flex-col gap-5">
            <button
              onClick={() => setDrawerOpen(false)}
              aria-label={t("nav.close")}
              className="absolute right-3 top-3 h-9 w-9 grid place-items-center rounded border border-grit-border text-stone-400"
            >
              ✕
            </button>
            {railContent(false)}
          </div>
        </Modal>
      ) : null}

      <Suspense fallback={null}>
        {timerOpen ? <TimerDialog onClose={() => setTimerOpen(false)} /> : null}
        {settingsOpen ? <SettingsDialog open onClose={() => setSettingsOpen(false)} /> : null}
        {paletteOpen ? <CommandPalette open onOpenChange={setPaletteOpen} /> : null}
      </Suspense>

      {trophyToast ? (
        <div className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:right-auto sm:left-6 z-50 bg-grit-panel border-2 border-grit-gold/70 text-grit-gold px-4 py-3 rounded shadow-[0_0_30px_-5px_#C2A676] text-sm font-display uppercase tracking-wider animate-in fade-in slide-in-from-bottom-3">
          {t("trophy.toast", { name: trophyToast })}
        </div>
      ) : null}
    </>
  );
}
