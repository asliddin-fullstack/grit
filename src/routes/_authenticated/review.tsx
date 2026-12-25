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
  done: "bg-grit-gold/80 border-grit-gold",
  missed: "bg-red-950/50 border-red-800/70",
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
  const maxXp = Math.max(1, ...ATTRIBUTES.map((a) => Math.max(r.xp[a], r.prevXp[a])));
  const delta = r.totalXp - r.prevTotalXp;
  const isCurrent = week === thisWeek;

  const tiles: { label: string; value: string; sub?: string }[] = [
    {
      label: t("review.kept"),
      value: r.rate === null ? "—" : `${Math.round(r.rate * 100)}%`,
      sub: r.expected > 0 ? t("review.keptOf", { kept: r.kept, n: r.expected }) : undefined,
    },
    {
      label: t("review.xp"),
      value: String(r.totalXp),
      sub:
        r.prevTotalXp > 0 || r.totalXp > 0
          ? t(delta >= 0 ? "review.up" : "review.down", { n: Math.abs(delta) })
          : undefined,
    },
    { label: t("review.quests"), value: String(r.questsDone) },
    { label: t("review.perfect"), value: String(r.perfectDays), sub: t("review.perfectSub") },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-6 max-w-4xl">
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

      <section aria-label={t("review.summary")} className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className="rounded border border-grit-border bg-grit-panel/60 px-4 py-3"
          >
            <p className="text-[11px] uppercase tracking-widest text-stone-400">{tile.label}</p>
            <p className="font-display text-3xl text-white tabular-nums mt-1">{tile.value}</p>
            {tile.sub ? <p className="text-[11px] text-stone-400 mt-0.5">{tile.sub}</p> : null}
          </div>
        ))}
      </section>

      <div className="grid gap-6 md:grid-cols-5">
        <section aria-labelledby="xp-title" className="md:col-span-3 flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2 border-b border-grit-border pb-2">
            <h2 id="xp-title" className="font-display text-lg text-white tracking-wide">
              {t("review.byAttr")}
            </h2>
            <span className="flex items-center gap-1.5 text-[11px] text-stone-400">
              <span aria-hidden className="inline-block w-0.5 h-3 bg-stone-300" />
              {t("review.lastWeek")}
            </span>
          </div>
          <ul className="flex flex-col gap-2.5">
            {ATTRIBUTES.map((a) => {
              const meta = ATTR_META[a];
              const now = r.xp[a];
              const prev = r.prevXp[a];
              return (
                <li
                  key={a}
                  className="grid grid-cols-[2.5rem_1fr_3rem] items-center gap-3"
                  title={t("review.barTip", { attr: meta.full, n: now, prev })}
                >
                  <span className="text-xs font-medium text-stone-300">{meta.label}</span>
                  <span className="relative h-4 rounded-sm bg-stone-900/80">
                    <span
                      className="absolute inset-y-0 left-0 rounded-r-[4px] transition-[width] duration-500"
                      style={{ width: `${(now / maxXp) * 100}%`, background: meta.color }}
                    />
                    {prev > 0 ? (
                      <span
                        aria-hidden
                        className="absolute -inset-y-1 w-0.5 bg-stone-200/80"
                        style={{ left: `calc(${(prev / maxXp) * 100}% - 1px)` }}
                      />
                    ) : null}
                  </span>
                  <span className="text-xs text-stone-200 tabular-nums text-right">{now}</span>
                </li>
              );
            })}
          </ul>
          {r.neglected ? (
            <div className="mt-1 rounded border border-grit-gold/30 bg-grit-gold/5 px-3 py-2.5 text-sm text-stone-200 flex flex-wrap items-center gap-x-3 gap-y-2">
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

        <section aria-labelledby="best-title" className="md:col-span-2 flex flex-col gap-3">
          <h2
            id="best-title"
            className="font-display text-lg text-white tracking-wide border-b border-grit-border pb-2"
          >
            {t("review.best")}
          </h2>
          {r.best ? (
            <div className="rounded border border-orange-500/30 bg-orange-950/20 px-4 py-3">
              <p className="font-display text-3xl text-orange-400 tabular-nums">
                🔥 {r.best.weekly ? t("habits.streakWeeks", { n: r.best.streak }) : r.best.streak}
              </p>
              <p className="text-sm text-stone-200 mt-1 break-words">{r.best.name}</p>
            </div>
          ) : (
            <p className="text-sm text-stone-400">{t("review.noStreak")}</p>
          )}
        </section>
      </div>

      <section aria-labelledby="habits-title" className="flex flex-col gap-3">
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
                    <th key={d} scope="col" className="font-normal pb-2 w-8 capitalize">
                      {weekdayName(d, lang, "narrow")}
                    </th>
                  ))}
                  <th scope="col" className="text-right font-normal pb-2 w-14">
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
                          className={`inline-block size-4 rounded-[3px] border ${MARK_STYLE[m]}`}
                        />
                      </td>
                    ))}
                    <td className="text-right py-2 text-xs text-stone-300 tabular-nums">
                      {h.kept}/{h.expected}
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
