import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { todayKey, useGrit } from "@/lib/grit/store";
import { ATTR_META, type Habit } from "@/lib/grit/types";
import { openDialog } from "@/lib/grit/ui-events";
import { useTodayKey } from "@/hooks/use-today";
import { useHabitToggle } from "@/components/grit/useHabitToggle";
import { useT } from "@/lib/i18n/react";
import { isImageSrc } from "@/lib/grit/images";
import { levelProgress, rankForLevel, totalXp } from "@/lib/grit/leveling";
import { StatStar } from "@/components/grit/StatStar";
import { CoinPurse } from "@/components/grit/CoinPurse";
import { GoalsPanel } from "@/components/grit/GoalsPanel";
import { QuestCard } from "@/components/grit/QuestCard";
import { RankMedal } from "@/components/grit/RankMedal";
import { Coin } from "@/components/grit/Coin";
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
  const state = useGrit();
  const total = totalXp(state.hero);
  const lvl = levelProgress(total);
  const rank = rankForLevel(lvl.level);
  const openQuests = [...state.quests]
    .filter((q) => !q.completedAt)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const activeQuests = openQuests.slice(0, 3);
  const stats = useWeekStats();

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-8 max-w-6xl relative">
      <header className="rounded-lg border border-grit-border bg-grit-panel/40 p-4 sm:p-6 flex flex-col gap-5 xl:flex-row xl:items-center xl:gap-8">
        <div className="flex items-center gap-5 sm:gap-8 flex-1 min-w-0">
          <div className="relative shrink-0">
            <div className="size-16 sm:size-32 rounded-lg overflow-hidden border-2 border-grit-gold/50 shadow-2xl relative z-10 bg-stone-900 grid place-items-center">
              {isImageSrc(state.hero.avatar) ? (
                <img
                  src={state.hero.avatar}
                  alt={t("settings.avatar")}
                  className="size-full object-cover"
                />
              ) : state.hero.avatar ? (
                <span className="text-4xl sm:text-6xl">{state.hero.avatar}</span>
              ) : (
                <span className="font-display text-3xl sm:text-5xl text-grit-gold">
                  {state.hero.name.slice(0, 1)}
                </span>
              )}
            </div>
            <div className="absolute -bottom-4 -right-4 sm:-bottom-6 sm:-right-6 z-20 scale-[0.6] sm:scale-100 origin-bottom-right">
              <RankMedal level={lvl.level} size={72} />
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-x-4 gap-y-1 flex-wrap">
              <h2 className="text-xl sm:text-4xl font-display font-bold text-white tracking-tight break-words">
                {state.hero.name}
              </h2>
              <span className="text-grit-gold/70 text-xs sm:text-sm font-medium uppercase tracking-[0.2em]">
                {t("dash.levelRank", { n: lvl.level, rank: rank.name })}
              </span>
            </div>
            <div className="mt-2 sm:mt-4 max-w-xl">
              <div className="flex flex-wrap justify-between gap-x-3 text-[11px] mb-1 px-1">
                <span className="text-stone-400">{t("dash.xp")}</span>
                <span className="text-grit-gold italic tabular-nums">
                  {t("dash.xpProgress", {
                    total: total.toLocaleString(dateLocale(lang)),
                    into: lvl.into,
                    need: lvl.need,
                  })}
                </span>
              </div>
              <div className="h-3 bg-stone-900 border border-stone-800 p-0.5 rounded-sm">
                <div
                  className="h-full bg-linear-to-r from-grit-gold/40 to-grit-gold rounded-xs shadow-[0_0_10px_rgba(194,166,118,0.4)] transition-all"
                  style={{ width: `${lvl.pct}%` }}
                />
              </div>
            </div>
            <div className="mt-2 sm:mt-4">
              <CoinPurse coins={state.coins} />
            </div>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-2 xl:w-[26rem] xl:shrink-0">
          <StatTile
            label={t("dash.stat.streak")}
            value={t("dash.stat.days", { n: stats.bestStreak })}
          />
          <StatTile
            label={t("dash.stat.week")}
            value={stats.weekRate === null ? "—" : `${stats.weekRate}%`}
          />
          <StatTile label={t("dash.stat.quests")} value={String(stats.questsWeek)} />
        </dl>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 flex flex-col gap-8">
          <TodayHabits />
          {openQuests.length > 0 ? (
            <section className="flex flex-col gap-4">
              <div className="flex justify-between items-end border-b border-grit-border pb-2">
                <h3 className="font-display text-xl tracking-wider text-white">
                  {t("nav.quests")}
                </h3>
                <Link
                  to="/quests"
                  className="text-xs text-stone-400 hover:text-grit-gold italic transition-colors py-2"
                >
                  {t("dash.questsLink", { n: openQuests.length })}
                </Link>
              </div>
              <div className="flex flex-col gap-3">
                {activeQuests.map((q) => (
                  <QuestCard key={q.id} quest={q} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
        <div className="lg:col-span-5 flex flex-col gap-8">
          <section
            aria-labelledby="attr-title"
            className="rounded-lg border border-grit-border bg-grit-panel/40 p-5"
          >
            <h3 id="attr-title" className="font-display text-xl tracking-wider text-white">
              {t("dash.attributes")}
            </h3>
            <StatStar hero={state.hero} className="w-full max-w-72 mx-auto" />
          </section>
          <GoalsPanel />
        </div>
      </div>
    </div>
  );
}

/** Today's habits, unchecked first, checkable right here. */
function TodayHabits() {
  const state = useGrit();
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
        className="flex items-center gap-2.5 min-h-10 px-2.5 py-1 rounded border border-grit-border bg-grit-panel/50"
      >
        <button
          type="button"
          onClick={() => {
            if (toggle(h, today, checked)) setPopped(h.id);
          }}
          aria-label={`${checked ? t("habits.uncheck") : t("habits.check")}: ${h.name}`}
          className={`${popped === h.id && checked ? "grit-pop " : ""}size-6 grit-touch shrink-0 rounded border-2 grid place-items-center text-xs transition-colors ${
            checked
              ? "bg-grit-gold/20 border-grit-gold text-grit-gold"
              : "border-stone-500 hover:border-grit-gold/60"
          }`}
        >
          {checked ? "✓" : ""}
        </button>
        <span
          className={`flex-1 min-w-0 text-sm break-words ${checked ? "text-stone-400 line-through" : "text-stone-100"}`}
        >
          {h.name}
        </span>
        <span className="text-[11px] shrink-0" style={{ color: meta.color }}>
          {meta.label}
        </span>
        <span className="text-xs text-orange-400 tabular-nums shrink-0">🔥 {h.streak}</span>
      </li>
    );
  }

  return (
    <section aria-labelledby="today-title" className="flex flex-col gap-3">
      <div className="flex justify-between items-end gap-3 border-b border-grit-border pb-2">
        <h3 id="today-title" className="font-display text-xl tracking-wider text-white">
          {t("today.title")}
        </h3>
        <Link to="/habits" className="text-xs text-stone-400 hover:text-grit-gold italic py-2">
          {t("today.allHabits")}
        </Link>
      </div>
      {total === 0 ? (
        <div className="flex flex-col items-start gap-3 p-4 rounded border border-dashed border-grit-border">
          <p className="text-sm text-stone-300">{t("today.empty")}</p>
          <button
            type="button"
            onClick={addFirst}
            className="px-4 py-2 min-h-10 text-xs uppercase tracking-widest font-display border border-grit-gold/50 text-grit-gold rounded hover:bg-grit-gold/10"
          >
            {t("today.addFirst")}
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <div className="h-2 flex-1 bg-stone-900 rounded-full overflow-hidden" aria-hidden>
              <div className="h-full bg-grit-gold transition-all" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs text-stone-300 tabular-nums">
              {t("today.progress", { done: done.length, total })}
            </span>
          </div>
          {open.length === 0 ? (
            <p className="text-sm text-grit-gold">{t("today.allDone")}</p>
          ) : null}
          <ul className="grid gap-1.5 xl:grid-cols-2">
            {open.map((h) => row(h, false))}
            {done.map((h) => row(h, true))}
          </ul>
        </>
      )}
    </section>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-grit-border bg-grit-bg/50 px-3 py-2.5 min-w-0">
      <dt className="text-[11px] leading-tight text-stone-400">{label}</dt>
      <dd className="mt-1 font-display text-lg text-grit-gold tabular-nums truncate">{value}</dd>
    </div>
  );
}

/** Best current streak, share of habit check-ins over the last 7 days, quests finished in 7 days. */
function useWeekStats() {
  const state = useGrit();
  const today = useTodayKey();
  const ids = state.habits.map((h) => h.id);
  let done = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - i);
    const log = state.habitLogs[todayKey(d)] ?? {};
    for (const id of ids) if (log[id]) done++;
  }
  const weekAgo = Date.now() - 7 * 86_400_000;
  return {
    bestStreak: state.habits.reduce((m, h) => Math.max(m, h.streak), 0),
    weekRate: ids.length ? Math.round((done / (ids.length * 7)) * 100) : null,
    questsWeek: state.quests.filter((q) => q.completedAt && q.completedAt >= weekAgo).length,
  };
}
