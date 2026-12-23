import { useEffect, useMemo, useRef, useState } from "react";
import { todayKey, useGrit } from "@/lib/grit/store";
import { useTodayKey } from "@/hooks/use-today";
import { useT } from "@/lib/i18n/react";
import { dateLocale, type Lang } from "@/lib/i18n";
import type { Habit } from "@/lib/grit/types";

const HISTORY_MONTHS = 12;
const CELL = "size-2.5";

type Cell = { date: string; count: number; future: boolean; dayIdx: number; month: number };

function mondayIndex(d: Date) {
  return (d.getDay() + 6) % 7;
}

function useWidth() {
  const [w, setW] = useState(1280);
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return w;
}

export function HabitHeatmap({
  habit,
  selectedDate,
  onSelectDate,
}: {
  habit?: Habit | null;
  selectedDate: string;
  onSelectDate: (date: string) => void;
}) {
  const state = useGrit();
  const today = useTodayKey();
  const width = useWidth();
  const { t, lang } = useT();
  const [mode, setMode] = useState<"grouped" | "months">("months");
  const [monthPage, setMonthPage] = useState(0);
  const [weekPage, setWeekPage] = useState(0);

  const boxRef = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(0);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBoxW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // A month is at most 6 week columns of 12px plus the 14px letter column and a 4px gap
  // (90px); months sit 20px apart. Arrows and padding take about 64px.
  const monthsPerPage = boxW
    ? Math.max(1, Math.floor((boxW - 64 + 20) / 110))
    : width < 640
      ? 2
      : 4;
  // Week columns are 12px; the letter column and arrows take about 82px.
  const weeksPerPage = boxW
    ? Math.min(53, Math.max(8, Math.floor((boxW - 82) / 12)))
    : width < 640
      ? 13
      : 26;

  const cells = useMemo<Cell[]>(() => {
    const now = new Date(today + "T00:00:00");
    const start = new Date(now.getFullYear(), now.getMonth() - (HISTORY_MONTHS - 1), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const out: Cell[] = [];
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = todayKey(d);
      const log = state.habitLogs[key] ?? {};
      out.push({
        date: key,
        count: habit ? (log[habit.id] ? 1 : 0) : Object.keys(log).length,
        future: d.getTime() > now.getTime(),
        dayIdx: mondayIndex(d),
        month: d.getMonth(),
      });
    }
    return out;
  }, [state.habitLogs, habit, today]);

  const max = Math.max(1, ...cells.map((c) => c.count));
  const color = (count: number, future: boolean) => {
    if (future) return "bg-transparent border border-grit-border/30";
    if (count === 0) return "bg-stone-800/50";
    const r = count / max;
    if (r < 0.34) return "bg-grit-gold/30";
    if (r < 0.67) return "bg-grit-gold/60";
    return "bg-grit-gold";
  };

  // Months
  const months = useMemo(() => {
    const g = new Map<string, Cell[]>();
    for (const c of cells) {
      const k = c.date.slice(0, 7);
      if (!g.has(k)) g.set(k, []);
      g.get(k)!.push(c);
    }
    return [...g.entries()].map(([key, days]) => ({
      key,
      label: new Date(days[0].date + "T00:00:00").toLocaleString(dateLocale(lang), {
        month: "short",
        year: "2-digit",
      }),
      days,
    }));
  }, [cells, lang]);
  const mEnd = months.length - monthPage;
  const mStart = Math.max(0, mEnd - monthsPerPage);
  const visibleMonths = months.slice(mStart, mEnd);

  // Weeks: full Monday-Sunday columns up to end of current week
  const weeks = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const lastWeekEnd = new Date(today);
    lastWeekEnd.setDate(today.getDate() + (6 - mondayIndex(today)));
    const endKey = todayKey(lastWeekEnd);
    const firstMon = cells.findIndex((c) => c.dayIdx === 0);
    const list = cells.slice(firstMon).filter((c) => c.date <= endKey);
    // pad beyond month end if week extends into next month
    const extra: Cell[] = [];
    while ((list.length + extra.length) % 7 !== 0) {
      const d = new Date(list[list.length - 1].date + "T00:00:00");
      d.setDate(d.getDate() + extra.length + 1);
      extra.push({
        date: todayKey(d),
        count: 0,
        future: true,
        dayIdx: mondayIndex(d),
        month: d.getMonth(),
      });
    }
    const all = [...list, ...extra];
    const out: Cell[][] = [];
    for (let i = 0; i < all.length; i += 7) out.push(all.slice(i, i + 7));
    return out;
  }, [cells]);
  const wEnd = weeks.length - weekPage;
  const wStart = Math.max(0, wEnd - weeksPerPage);
  const visibleWeeks = weeks.slice(wStart, wEnd);
  // Month names are about three columns wide: label a column only when its month starts
  // there and the previous label is at least three columns back, and never in the last two.
  const monthLabelCols = new Set<number>();
  let lastLabel = -99;
  visibleWeeks.forEach((col, ci) => {
    const starts = ci === 0 || visibleWeeks[ci - 1][0].month !== col[0].month;
    if (starts && ci - lastLabel >= 3 && ci <= visibleWeeks.length - 3) {
      monthLabelCols.add(ci);
      lastLabel = ci;
    }
  });

  const switchMode = () => {
    setMode((m) => (m === "grouped" ? "months" : "grouped"));
    setMonthPage(0);
    setWeekPage(0);
  };

  const dayButton = (c: Cell) => (
    <button
      type="button"
      key={c.date}
      title={`${c.date} · ${c.count}`}
      aria-label={
        habit
          ? t(c.count ? "heat.done" : "heat.notDone", { date: c.date })
          : t("heat.count", { date: c.date, n: c.count })
      }
      aria-pressed={selectedDate === c.date}
      disabled={c.future}
      onClick={() => onSelectDate(c.date)}
      className={`${CELL} rounded-[2px] transition-transform ${
        c.future ? "cursor-default" : "hover:scale-110 hover:ring-1 hover:ring-grit-gold/50"
      } ${color(c.count, c.future)} ${selectedDate === c.date ? "ring-1 ring-grit-gold" : ""}`}
    />
  );

  return (
    <div
      ref={boxRef}
      className="bg-transparent border border-grit-border/60 rounded-lg p-3 flex flex-col gap-2 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-[11px] uppercase tracking-[0.25em] text-grit-gold/90 whitespace-nowrap truncate">
          {habit ? habit.name : t("heat.all")}
        </h3>
        <button
          type="button"
          onClick={switchMode}
          className="grit-touch text-[11px] uppercase tracking-widest px-2 py-1 border border-grit-border rounded text-muted-foreground hover:text-grit-gold hover:border-grit-gold/50 transition-colors"
        >
          {mode === "grouped" ? t("heat.grouped") : t("heat.months")}
        </button>
      </div>

      {mode === "months" ? (
        <div className="flex items-center gap-2">
          <ArrowBtn
            dir="left"
            disabled={mStart <= 0}
            onClick={() => setMonthPage((p) => p + monthsPerPage)}
          />
          <div className="flex-1 flex gap-5 justify-center">
            {visibleMonths.map((m) => {
              const padded: (Cell | null)[] = [];
              for (let i = 0; i < m.days[0].dayIdx; i++) padded.push(null);
              padded.push(...m.days);
              while (padded.length % 7) padded.push(null);
              const cols: (Cell | null)[][] = [];
              for (let i = 0; i < padded.length; i += 7) cols.push(padded.slice(i, i + 7));
              return (
                <div key={m.key} className="flex flex-col gap-1.5">
                  <div className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground text-center">
                    {m.label}
                  </div>
                  <div className="flex gap-1">
                    <Labels />
                    <div className="flex gap-0.5">
                      {cols.map((col, ci) => (
                        <div key={ci} className="flex flex-col gap-0.5">
                          {col.map((c, i) =>
                            c ? dayButton(c) : <span key={i} className={CELL} />,
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <ArrowBtn
            dir="right"
            disabled={monthPage <= 0}
            onClick={() => setMonthPage((p) => Math.max(0, p - monthsPerPage))}
          />
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <ArrowBtn
            dir="left"
            disabled={wStart <= 0}
            onClick={() => setWeekPage((p) => p + weeksPerPage)}
          />
          <div className="flex-1 flex justify-center">
            <div className="flex gap-1">
              <div className="flex flex-col gap-0.5">
                <span className="h-3" />
                <Labels />
              </div>
              <div className="flex gap-0.5">
                {visibleWeeks.map((col, ci) => {
                  const first = col[0];
                  const showMonth = monthLabelCols.has(ci);
                  return (
                    <div key={first.date} className="flex flex-col gap-0.5">
                      <span className="h-3 w-2.5 overflow-visible whitespace-nowrap text-[11px] uppercase leading-3 text-muted-foreground/70">
                        {showMonth
                          ? new Date(first.date + "T00:00:00").toLocaleString(dateLocale(lang), {
                              month: "short",
                            })
                          : ""}
                      </span>
                      {col.map(dayButton)}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <ArrowBtn
            dir="right"
            disabled={weekPage <= 0}
            onClick={() => setWeekPage((p) => Math.max(0, p - weeksPerPage))}
          />
        </div>
      )}
    </div>
  );
}

// 2024-01-01 was a Monday: seven days from it give the narrow weekday names, Monday first.
function dayLabels(lang: Lang): string[] {
  return Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 1 + i).toLocaleDateString(dateLocale(lang), { weekday: "narrow" }),
  );
}

function Labels() {
  const { lang } = useT();
  return (
    <div className="flex flex-col gap-0.5 text-[11px] text-muted-foreground/60">
      {dayLabels(lang).map((d, i) => (
        <span key={i} className="h-2.5 w-3.5 flex items-center justify-end leading-none">
          {d}
        </span>
      ))}
    </div>
  );
}

function ArrowBtn({
  dir,
  disabled,
  onClick,
}: {
  dir: "left" | "right";
  disabled?: boolean;
  onClick: () => void;
}) {
  const { t } = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === "left" ? t("heat.older") : t("heat.newer")}
      className="size-6 grit-touch shrink-0 grid place-items-center text-muted-foreground hover:text-grit-gold disabled:opacity-20 disabled:cursor-not-allowed transition-colors text-base leading-none"
    >
      {dir === "left" ? "‹" : "›"}
    </button>
  );
}

export function longestStreak(habitId: string, logs: Record<string, Record<string, true>>): number {
  const dates = Object.keys(logs)
    .filter((d) => logs[d]?.[habitId])
    .sort();
  if (dates.length === 0) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < dates.length; i++) {
    const prev = new Date(dates[i - 1] + "T00:00:00").getTime();
    const next = new Date(dates[i] + "T00:00:00").getTime();
    cur = Math.round((next - prev) / 86400000) === 1 ? cur + 1 : 1;
    if (cur > best) best = cur;
  }
  return best;
}
