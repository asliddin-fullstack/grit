import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { grit, useGrit } from "@/lib/grit/store";
import { ATTR_META, type Habit } from "@/lib/grit/types";
import { isDueOn, scheduleOf, weekChecks } from "@/lib/grit/schedule";
import { defaultReviewWeek, weekReview } from "@/lib/grit/review";
import { Ring } from "@/components/grit/ReviewCharts";
import { weekdayName, weekOf, WEEK } from "@/lib/grit/schedule";
import { CalendarCheck, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Burst } from "@/components/grit/Burst";
import { openDialog } from "@/lib/grit/ui-events";
import { useTodayKey } from "@/hooks/use-today";
import { useHabitToggle } from "@/components/grit/useHabitToggle";
import { useT } from "@/lib/i18n/react";
import { isImageSrc } from "@/lib/grit/images";
import { levelProgress, rankForLevel, totalXp } from "@/lib/grit/leveling";
import { AttributeHud } from "@/components/grit/AttributeHud";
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

/** Makes a progress card image and opens the share sheet (or downloads it). */
function ShareButton() {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          // Loaded on demand: the card drawer isn't needed to show the dashboard.
          const { shareProgress } = await import("@/lib/grit/share");
          const how = await shareProgress(grit.getState());
          if (how === "downloaded") toast.success(t("share.saved"));
        } catch {
          toast.error(t("share.failed"));
        } finally {
          setBusy(false);
        }
      }}
      aria-label={t("share.button")}
      title={t("share.button")}
      className="self-center size-9 grid place-items-center rounded text-stone-400 hover:text-grit-gold hover:bg-grit-gold/10 disabled:opacity-50"
    >
      <Share2 className="size-4" />
    </button>
  );
}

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

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-8 max-w-6xl relative">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-6">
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
              <ShareButton />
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
        <AttributeHud
          hero={state.hero}
          className="w-full max-w-[380px] lg:w-[340px] shrink-0 self-center -my-2"
        />
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 flex flex-col gap-8">
          <ReviewBanner />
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
          <GoalsPanel />
          <WeekCard />
        </div>
      </div>
    </div>
  );
}

/** This week at a glance: how much of each day's habits got done, and the XP so far. */
function WeekCard() {
  const state = useGrit();
  const today = useTodayKey();
  const { t, lang } = useT();
  const r = weekReview(state, weekOf(today), today);
  if (state.habits.length === 0) return null;
  const perDay = r.days.map((d, i) => {
    const due = r.habits.filter((h) => h.days[i] === "done" || h.days[i] === "missed").length;
    const done = r.habits.filter((h) => h.days[i] === "done").length;
    return { d, done, pct: due > 0 ? done / due : done > 0 ? 1 : 0, future: d > today };
  });
  return (
    <section
      aria-labelledby="week-card"
      className="rounded border border-grit-border bg-grit-panel/60 p-5 flex flex-col gap-4"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="week-card" className="font-display text-lg text-white tracking-wide">
          {t("week.title")}
        </h3>
        <Link to="/review" className="text-xs text-stone-400 hover:text-grit-gold italic py-1">
          {t("week.full")}
        </Link>
      </div>
      <div className="grid grid-cols-7 gap-1" role="list">
        {perDay.map((p, i) => {
          const isToday = p.d === today;
          return (
            <div
              key={p.d}
              role="listitem"
              className="flex flex-col items-center gap-1.5"
              title={t("week.dayTip", { day: weekdayName(WEEK[i], lang), n: p.done })}
            >
              <span className="sr-only">
                {t("week.dayTip", { day: weekdayName(WEEK[i], lang), n: p.done })}
              </span>
              <Ring value={p.future ? null : p.pct} size={34} stroke={4} dim={!isToday}>
                {p.pct >= 1 && !p.future ? (
                  <span aria-hidden className="text-[11px] text-grit-gold">
                    ✓
                  </span>
                ) : null}
              </Ring>
              <span
                className={`text-[10px] uppercase ${isToday ? "text-grit-gold" : "text-stone-500"}`}
              >
                {weekdayName(WEEK[i], lang, "narrow")}
              </span>
            </div>
          );
        })}
      </div>
      <dl className="grid grid-cols-2 gap-3 border-t border-grit-border/60 pt-3">
        <div>
          <dt className="text-[11px] uppercase tracking-widest text-stone-400">
            {t("review.kept")}
          </dt>
          <dd className="font-display text-xl text-white tabular-nums">
            {r.rate === null ? "—" : `${Math.round(r.rate * 100)}%`}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-widest text-stone-400">{t("review.xp")}</dt>
          <dd className="font-display text-xl text-white tabular-nums">{r.totalXp}</dd>
        </div>
      </dl>
    </section>
  );
}

/** On Sundays and Mondays, until it's opened: a nudge to look back at the week. */
function ReviewBanner() {
  const state = useGrit();
  const today = useTodayKey();
  const { t } = useT();
  const dow = new Date(today + "T12:00:00").getDay();
  const week = defaultReviewWeek(today);
  if ((dow !== 0 && dow !== 1) || state.habits.length === 0) return null;
  if (state.settings.reviewSeen === week) return null;
  return (
    <Link
      to="/review"
      className="group flex items-center gap-3 rounded border border-grit-gold/40 bg-grit-gold/5 px-4 py-3 hover:bg-grit-gold/10 transition-colors"
    >
      <CalendarCheck aria-hidden className="size-5 text-grit-gold shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block font-display text-sm text-white tracking-wide">
          {t(dow === 1 ? "review.bannerLast" : "review.bannerThis")}
        </span>
        <span className="block text-xs text-stone-400">{t("review.bannerSub")}</span>
      </span>
      <span aria-hidden className="text-grit-gold transition-transform group-hover:translate-x-0.5">
        →
      </span>
    </Link>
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
  const all = [...state.habits].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const ordered = all.filter((h) => isDueOn(h, state.habitLogs, today));
  const resting = all.length - ordered.length;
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
    const sched = scheduleOf(h);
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
          className={`${popped === h.id && checked ? "grit-pop " : ""}relative size-6 grit-touch shrink-0 rounded border-2 grid place-items-center text-xs transition-colors ${
            checked
              ? "bg-grit-gold/20 border-grit-gold text-grit-gold"
              : "border-stone-500 hover:border-grit-gold/60"
          }`}
        >
          {checked ? "✓" : ""}
          {popped === h.id && checked ? <Burst color={meta.color} /> : null}
        </button>
        <span
          className={`flex-1 min-w-0 text-sm break-words ${checked ? "text-stone-400 line-through" : "text-stone-100"}`}
        >
          {h.name}
        </span>
        <span className="text-[11px] shrink-0" style={{ color: meta.color }}>
          {meta.label}
        </span>
        {sched.kind === "weekly" ? (
          <span className="text-[11px] text-stone-400 tabular-nums shrink-0">
            {weekChecks(h.id, state.habitLogs, today)}/{sched.times}
          </span>
        ) : null}
        <span className="text-xs text-orange-400 tabular-nums shrink-0">
          🔥 {sched.kind === "weekly" ? t("habits.streakWeeks", { n: h.streak }) : h.streak}
        </span>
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
      {all.length === 0 ? (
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
          <ul className="grid gap-1.5">
            {open.map((h) => row(h, false))}
            {done.map((h) => row(h, true))}
          </ul>
          {resting > 0 ? (
            <p className="text-[11px] text-stone-500">{t("sched.restToday", { n: resting })}</p>
          ) : null}
        </>
      )}
    </section>
  );
}
