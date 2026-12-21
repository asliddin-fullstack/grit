import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useAegis } from "@/lib/aegis/store";
import { ATTR_META, type Habit } from "@/lib/aegis/types";
import { openDialog } from "@/lib/aegis/ui-events";
import { useTodayKey } from "@/hooks/use-today";
import { useHabitToggle } from "@/components/aegis/useHabitToggle";
import { useT } from "@/lib/i18n/react";
import { isImageSrc } from "@/lib/aegis/images";
import { levelProgress, rankForLevel, totalXp } from "@/lib/aegis/leveling";
import { AttributeGrid } from "@/components/aegis/AttributeGrid";
import { GoalsPanel } from "@/components/aegis/GoalsPanel";
import { QuestCard } from "@/components/aegis/QuestCard";
import { RankMedal } from "@/components/aegis/RankMedal";
import { Coin } from "@/components/aegis/Coin";
import { SettingsDialog, SettingsButton } from "@/components/aegis/SettingsDialog";
import { dateLocale } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Grit" },
      {
        name: "description",
        content: "View your hero, attributes, goals, and active quests.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { t, lang } = useT();
  const state = useAegis();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const total = totalXp(state.hero);
  const lvl = levelProgress(total);
  const rank = rankForLevel(lvl.level);
  const openQuests = [...state.quests]
    .filter((q) => !q.completedAt)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const activeQuests = openQuests.slice(0, 3);

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-8 max-w-7xl relative">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 lg:top-10 lg:right-10 z-10">
        <SettingsButton onClick={() => setSettingsOpen(true)} />
      </div>

      <header className="flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-8 pr-14">
        <div className="relative shrink-0">
          <div className="size-24 sm:size-32 rounded-lg overflow-hidden border-2 border-dota-gold/50 shadow-2xl relative z-10 bg-stone-900 grid place-items-center">
            {isImageSrc(state.hero.avatar) ? (
              <img
                src={state.hero.avatar}
                alt={t("settings.avatar")}
                className="size-full object-cover"
              />
            ) : state.hero.avatar ? (
              <span className="text-6xl">{state.hero.avatar}</span>
            ) : (
              <span className="font-display text-5xl text-dota-gold">
                {state.hero.name.slice(0, 1)}
              </span>
            )}
          </div>
          <div className="absolute -bottom-6 -right-6 z-20">
            <RankMedal level={lvl.level} size={72} />
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-x-4 gap-y-1 flex-wrap">
            <h2 className="text-2xl sm:text-4xl font-display font-bold text-white tracking-tight break-words">
              {state.hero.name}
            </h2>
            <span className="text-dota-gold/70 text-xs sm:text-sm font-medium uppercase tracking-[0.2em]">
              {t("dash.levelRank", { n: lvl.level, rank: rank.name })}
            </span>
          </div>
          <div className="mt-4 max-w-xl">
            <div className="flex flex-wrap justify-between gap-x-3 text-[10px] mb-1 px-1">
              <span className="text-stone-400">{t("dash.xp")}</span>
              <span className="text-dota-gold italic tabular-nums">
                {t("dash.xpProgress", {
                  total: total.toLocaleString(dateLocale(lang)),
                  into: lvl.into,
                  need: lvl.need,
                })}
              </span>
            </div>
            <div className="h-3 bg-stone-900 border border-stone-800 p-0.5 rounded-sm">
              <div
                className="h-full bg-linear-to-r from-dota-gold/40 to-dota-gold rounded-xs shadow-[0_0_10px_rgba(194,166,118,0.4)] transition-all"
                style={{ width: `${lvl.pct}%` }}
              />
            </div>
          </div>
          <div className="mt-4 flex gap-4 text-sm items-center">
            <Coin tier="gold" size={22} amount={state.coins.gold} />
            <Coin tier="silver" size={22} amount={state.coins.silver} />
            <Coin tier="bronze" size={22} amount={state.coins.bronze} />
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 flex flex-col gap-8">
          <TodayHabits />
          <section className="flex flex-col gap-4">
            <div className="flex justify-between items-end border-b border-dota-border pb-2">
              <h3 className="font-display text-xl tracking-wider text-white">{t("nav.quests")}</h3>
              <Link
                to="/quests"
                className="text-xs text-stone-400 hover:text-dota-gold italic transition-colors py-2"
              >
                {t("dash.questsLink", { n: openQuests.length })}
              </Link>
            </div>
            <div className="flex flex-col gap-3">
              {activeQuests.length === 0 ? (
                <p className="text-sm text-stone-400 italic p-4">{t("dash.noQuests")}</p>
              ) : (
                activeQuests.map((q) => <QuestCard key={q.id} quest={q} />)
              )}
            </div>
          </section>
        </div>
        <div className="lg:col-span-5">
          <GoalsPanel />
        </div>
      </div>

      <AttributeGrid />

      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

/** Today's habits, unchecked first, checkable right here. */
function TodayHabits() {
  const state = useAegis();
  const today = useTodayKey();
  const toggle = useHabitToggle();
  const navigate = useNavigate();
  const { t } = useT();
  const [popped, setPopped] = useState<string | null>(null);
  const log = state.habitLogs[today] ?? {};
  const ordered = [...state.habits].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const open = ordered.filter((h) => !log[h.id]);
  const done = ordered.filter((h) => log[h.id]);
  const total = ordered.length;
  const pct = total ? Math.round((done.length / total) * 100) : 0;

  function addFirst() {
    navigate({ to: "/habits" });
    openDialog("habit");
  }

  function row(h: Habit, checked: boolean) {
    const meta = ATTR_META[h.attribute];
    return (
      <li
        key={h.id}
        className="flex items-center gap-3 min-h-12 px-3 rounded border border-dota-border bg-dota-panel/50"
      >
        <button
          type="button"
          onClick={() => {
            if (toggle(h, today, checked)) setPopped(h.id);
          }}
          aria-label={`${checked ? t("habits.uncheck") : t("habits.check")}: ${h.name}`}
          className={`${popped === h.id && checked ? "aegis-pop " : ""}size-7 aegis-touch shrink-0 rounded border-2 grid place-items-center text-sm transition-colors ${
            checked
              ? "bg-dota-gold/20 border-dota-gold text-dota-gold"
              : "border-stone-500 hover:border-dota-gold/60"
          }`}
        >
          {checked ? "✓" : ""}
        </button>
        <span
          className={`flex-1 min-w-0 text-sm break-words ${checked ? "text-stone-400 line-through" : "text-stone-100"}`}
        >
          {h.name}
        </span>
        <span className="text-[10px] shrink-0" style={{ color: meta.color }}>
          {meta.label}
        </span>
        <span className="text-xs text-orange-400 tabular-nums shrink-0">🔥 {h.streak}</span>
      </li>
    );
  }

  return (
    <section aria-labelledby="today-title" className="flex flex-col gap-3">
      <div className="flex justify-between items-end gap-3 border-b border-dota-border pb-2">
        <h3 id="today-title" className="font-display text-xl tracking-wider text-white">
          {t("today.title")}
        </h3>
        <Link to="/habits" className="text-xs text-stone-400 hover:text-dota-gold italic py-2">
          {t("today.allHabits")}
        </Link>
      </div>
      {total === 0 ? (
        <div className="flex flex-col items-start gap-3 p-4 rounded border border-dashed border-dota-border">
          <p className="text-sm text-stone-300">{t("today.empty")}</p>
          <button
            type="button"
            onClick={addFirst}
            className="px-4 py-2 min-h-10 text-xs uppercase tracking-widest font-display border border-dota-gold/50 text-dota-gold rounded hover:bg-dota-gold/10"
          >
            {t("today.addFirst")}
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <div className="h-2 flex-1 bg-stone-900 rounded-full overflow-hidden" aria-hidden>
              <div className="h-full bg-dota-gold transition-all" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs text-stone-300 tabular-nums">
              {t("today.progress", { done: done.length, total })}
            </span>
          </div>
          {open.length === 0 ? (
            <p className="text-sm text-dota-gold">{t("today.allDone")}</p>
          ) : null}
          <ul className="flex flex-col gap-2">
            {open.map((h) => row(h, false))}
            {done.map((h) => row(h, true))}
          </ul>
        </>
      )}
    </section>
  );
}
