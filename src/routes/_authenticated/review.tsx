import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { grit, useGrit } from "@/lib/grit/store";
import { ATTRIBUTES, ATTR_META } from "@/lib/grit/types";
import { defaultReviewWeek, weekReview, type DayMark } from "@/lib/grit/review";
import { addDays, weekdayName, weekOf, WEEK } from "@/lib/grit/schedule";
import { useTodayKey } from "@/hooks/use-today";
import { openDialog } from "@/lib/grit/ui-events";
import { dateLocale } from "@/lib/i18n";
import { useT } from "@/lib/i18n/react";
import { AttrRadar, DailyXpChart, PerfectDots, Ring } from "@/components/grit/ReviewCharts";

export const Route = createFileRoute("/_authenticated/review")({
  head: () => ({
    meta: [
      { title: "Weekly review — Grit" },
      {
        name: "description",
        content: "How your week went: habits kept, XP earned, what to work on.",
      },
    ],
  }),
  component: ReviewPage,
});

const MARK_STYLE: Record<DayMark, string> = {
  done: "bg-gradient-to-br from-grit-gold to-grit-gold/60 border-grit-gold shadow-[0_0_10px_-3px_var(--grit-gold)]",
  missed: "bg-red-950/40 border-red-800/70",
  rest: "border-dashed border-stone-700",
  frozen: "bg-sky-400/30 border-sky-300/70",
  future: "border-stone-800",
};

function ReviewPage() {
  const { t, lang } = useT();
  const state = useGrit();
  const today = useTodayKey();
  const thisWeek = weekOf(today);
  const [week, setWeek] = useState(() => defaultReviewWeek(today));
  const r = useMemo(() => weekReview(state, week, today), [state, week, today]);

  // Opening the review counts as having seen it, which hides the dashboard banner.
  const seen = defaultReviewWeek(today);
  useEffect(() => {
    if (state.settings.reviewSeen !== seen) grit.setSettings({ reviewSeen: seen });
  }, [state.settings.reviewSeen, seen]);

  const fmt = new Intl.DateTimeFormat(dateLocale(lang), { day: "numeric", month: "short" });
  const day = (k: string) => fmt.format(new Date(k + "T12:00:00"));
  const range = `${day(week)} – ${day(addDays(week, 6))}`;
  const delta = r.totalXp - r.prevTotalXp;
  const isCurrent = week === thisWeek;

  const short = WEEK.map((d) => weekdayName(d, lang, "narrow"));
  const todayIndex = isCurrent ? r.days.indexOf(today) : -1;
  const panel =
    "rounded-lg border border-grit-border bg-grit-panel/50 p-4 sm:p-5 flex flex-col gap-4";
  const h2 = "font-display text-lg text-white tracking-wide";

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-6 max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-white tracking-wider">{t("review.title")}</h1>
          <p className="text-sm text-stone-400 mt-1 italic">
            {isCurrent ? t("review.soFar") : t("review.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label={t("review.pickWeek")}>
          <button
            type="button"
            onClick={() => setWeek((w) => addDays(w, -7))}
            aria-label={t("review.prev")}
            className="grit-icon-btn grit-icon-btn-hover"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span
            className="min-w-36 text-center text-sm text-stone-200 tabular-nums"
            aria-live="polite"
          >
            {range}
          </span>
          <button
            type="button"
            onClick={() => setWeek((w) => addDays(w, 7))}
            disabled={isCurrent}
            aria-label={t("review.next")}
            className="grit-icon-btn grit-icon-btn-hover disabled:opacity-30"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </header>

      <section
        aria-label={t("review.summary")}
        className="relative overflow-hidden rounded-lg border border-grit-gold/25 bg-gradient-to-br from-grit-gold/[0.07] via-grit-panel/60 to-grit-panel/30 p-5 sm:p-6 grid gap-6 md:grid-cols-[auto_1fr] items-center"
      >
        <div className="flex justify-center md:justify-start">
          <Ring value={r.rate} size={148} stroke={11}>
            <span className="font-display text-4xl text-white tabular-nums leading-none">
              {r.rate === null ? "—" : `${Math.round(r.rate * 100)}%`}
            </span>
            <span className="mt-1.5 text-[10px] uppercase tracking-[0.2em] text-stone-400">
              {t("review.kept")}
            </span>
            {r.expected > 0 ? (
              <span className="mt-1 text-[11px] text-stone-400 tabular-nums">
                {r.kept}/{r.expected}
              </span>
            ) : null}
          </Ring>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5">
          <div className="flex flex-col gap-1">
            <dt className="text-[11px] uppercase tracking-widest text-stone-400">
              {t("review.xp")}
            </dt>
            <dd className="font-display text-3xl text-white tabular-nums">{r.totalXp}</dd>
            {r.prevTotalXp > 0 || r.totalXp > 0 ? (
              <dd
                className={`self-start rounded-full px-2 py-0.5 text-[11px] tabular-nums border ${
                  delta >= 0
                    ? "border-grit-gold/40 text-grit-gold bg-grit-gold/10"
                    : "border-stone-600 text-stone-300 bg-stone-800/40"
                }`}
              >
                {delta >= 0 ? "▲ " : "▼ "}
                {t(delta >= 0 ? "review.up" : "review.down", { n: Math.abs(delta) })}
              </dd>
            ) : null}
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-[11px] uppercase tracking-widest text-stone-400">
              {t("review.quests")}
            </dt>
            <dd className="font-display text-3xl text-white tabular-nums">{r.questsDone}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-[11px] uppercase tracking-widest text-stone-400">
              {t("review.perfect")}
            </dt>
            <dd className="font-display text-3xl text-white tabular-nums">{r.perfectDays}</dd>
            <dd>
              <PerfectDots perfect={r.perfect} labels={short} />
              <span className="sr-only">{t("review.perfectSub")}</span>
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="xp-title" className={panel}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="xp-title" className={h2}>
              {t("review.byAttr")}
            </h2>
            <Legend now={t("review.thisWeek")} prev={t("review.lastWeek")} />
          </div>
          <AttrRadar
            now={r.xp}
            prev={r.prevXp}
            tip={(a) =>
              t("review.barTip", { attr: ATTR_META[a].full, n: r.xp[a], prev: r.prevXp[a] })
            }
          />
          {r.neglected ? (
            <div className="rounded border border-grit-gold/30 bg-grit-gold/5 px-3 py-2.5 text-sm text-stone-200 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="flex-1 min-w-48">
                {t("review.neglected", { attr: ATTR_META[r.neglected].full })}
              </span>
              <button
                type="button"
                onClick={() => openDialog("habit")}
                className="min-h-9 px-3 text-xs uppercase tracking-widest font-display border border-grit-gold/50 text-grit-gold rounded hover:bg-grit-gold/10"
              >
                {t("review.addHabit")}
              </button>
            </div>
          ) : r.totalXp === 0 ? (
            <p className="text-sm text-stone-400">{t("review.noXp")}</p>
          ) : null}
        </section>

        <section aria-labelledby="daily-title" className={panel}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="daily-title" className={h2}>
              {t("review.daily")}
            </h2>
            <Legend now={t("review.thisWeek")} prev={t("review.lastWeek")} />
          </div>
          <div className="pt-4">
            <DailyXpChart
              now={r.dailyXp}
              prev={r.prevDailyXp}
              labels={short}
              todayIndex={todayIndex}
              tip={(i) =>
                t("review.dayTip", {
                  day: weekdayName(WEEK[i], lang),
                  n: r.dailyXp[i],
                  prev: r.prevDailyXp[i],
                })
              }
            />
          </div>
          <div className="mt-auto rounded border border-orange-500/30 bg-gradient-to-r from-orange-950/40 to-transparent px-4 py-3 flex items-center gap-4">
            <span aria-hidden className="text-3xl motion-safe:animate-pulse">
              🔥
            </span>
            <div className="min-w-0">
              <h3 id="best-title" className="text-[11px] uppercase tracking-widest text-stone-400">
                {t("review.best")}
              </h3>
              {r.best ? (
                <p className="text-stone-100 break-words">
                  <span className="font-display text-2xl text-orange-400 tabular-nums mr-2">
                    {r.best.weekly ? t("habits.streakWeeks", { n: r.best.streak }) : r.best.streak}
                  </span>
                  {r.best.name}
                </p>
              ) : (
                <p className="text-sm text-stone-400">{t("review.noStreak")}</p>
              )}
            </div>
          </div>
        </section>
      </div>

      <section
        aria-labelledby="habits-title"
        className="rounded-lg border border-grit-border bg-grit-panel/50 p-4 sm:p-5 flex flex-col gap-3"
      >
        <h2
          id="habits-title"
          className="font-display text-lg text-white tracking-wide border-b border-grit-border pb-2"
        >
          {t("review.habits")}
        </h2>
        {r.habits.length === 0 ? (
          <div className="flex flex-wrap items-center gap-3 text-sm text-stone-400">
            {t("review.noHabits")}
            <Link to="/habits" className="text-grit-gold underline underline-offset-2">
              {t("today.allHabits")}
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-widest text-stone-500">
                  <th scope="col" className="text-left font-normal pb-2">
                    {t("review.habit")}
                  </th>
                  {WEEK.map((d) => (
                    <th key={d} scope="col" className="font-normal pb-2 w-9 capitalize">
                      {weekdayName(d, lang, "narrow")}
                    </th>
                  ))}
                  <th scope="col" className="text-right font-normal pb-2 sm:w-32">
                    {t("review.score")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.habits.map((h) => (
                  <tr key={h.id} className="border-t border-grit-border/50">
                    <th
                      scope="row"
                      className="text-left font-normal py-2 pr-3 text-stone-100 break-words"
                    >
                      <span
                        className="mr-2 text-[11px]"
                        style={{ color: ATTR_META[h.attribute].color }}
                      >
                        {ATTR_META[h.attribute].label}
                      </span>
                      {h.name}
                    </th>
                    {h.days.map((m, i) => (
                      <td key={i} className="text-center py-2">
                        <span
                          role="img"
                          aria-label={`${weekdayName(WEEK[i], lang)}: ${t(`review.mark.${m}`)}`}
                          title={t(`review.mark.${m}`)}
                          className={`inline-block size-5 rounded-md border ${MARK_STYLE[m]}`}
                        />
                      </td>
                    ))}
                    <td className="py-2 pl-3">
                      <span className="flex items-center justify-end gap-2">
                        <span
                          aria-hidden
                          className="hidden sm:block w-16 h-1.5 rounded-full bg-stone-800 overflow-hidden"
                        >
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: `${h.expected > 0 ? Math.min(1, h.kept / h.expected) * 100 : 0}%`,
                              background: ATTR_META[h.attribute].color,
                            }}
                          />
                        </span>
                        <span className="text-xs text-stone-300 tabular-nums w-8 text-right">
                          {h.kept}/{h.expected}
                        </span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-400">
              {(["done", "missed", "rest", "frozen"] as const).map((m) => (
                <span key={m} className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className={`inline-block size-3 rounded-[3px] border ${MARK_STYLE[m]}`}
                  />
                  {t(`review.mark.${m}`)}
                </span>
              ))}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function Legend({ now, prev }: { now: string; prev: string }) {
  return (
    <span className="flex items-center gap-3 text-[11px] text-stone-400">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="inline-block w-3 h-2 rounded-[2px] bg-grit-gold" />
        {now}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden
          className="inline-block w-3 h-2 rounded-[2px] border border-dashed border-stone-400"
        />
        {prev}
      </span>
    </span>
  );
}
