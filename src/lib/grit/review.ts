// The weekly review: what a Monday–Sunday week looked like. Pure: no store imports.
import { addDays, isScheduledOn, scheduleOf } from "./schedule";
import { todayKey } from "./store-keys";
import { ATTRIBUTES, type Attribute, type GritState } from "./types";

export type DayMark = "done" | "missed" | "rest" | "frozen" | "future";

export interface HabitWeek {
  id: string;
  name: string;
  attribute: Attribute;
  /** One mark per day, Monday first. */
  days: DayMark[];
  kept: number;
  expected: number;
  /** "N times a week" target, when the habit has one. */
  target?: number;
}

export interface WeekReview {
  weekStart: string;
  days: string[];
  xp: Record<Attribute, number>;
  totalXp: number;
  prevXp: Record<Attribute, number>;
  prevTotalXp: number;
  questsDone: number;
  kept: number;
  expected: number;
  /** Share of expected habit checks that were made, 0..1 (null when nothing was expected). */
  rate: number | null;
  /** Days every habit due that day was checked. */
  perfectDays: number;
  /** Monday first: whether that day was perfect. */
  perfect: boolean[];
  /** Monday first: XP earned that day, this week and the week before. */
  dailyXp: number[];
  prevDailyXp: number[];
  habits: HabitWeek[];
  best: { name: string; streak: number; weekly: boolean } | null;
  /** The attribute that got the least XP this week, when anything was earned at all. */
  neglected: Attribute | null;
}

const zero = (): Record<Attribute, number> => ({ str: 0, agi: 0, int: 0, vit: 0, cha: 0 });

/** XP per attribute for each day (Monday first) of the week starting `weekStart`. */
export function weekXpByDay(state: GritState, weekStart: string): Record<Attribute, number>[] {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const out = days.map(zero);
  const index = new Map(days.map((d, i) => [d, i]));
  const habitById = new Map(state.habits.map((h) => [h.id, h]));
  const add = (ms: number | undefined, attr: Attribute, xp: number) => {
    const i = ms ? index.get(todayKey(new Date(ms))) : undefined;
    if (i !== undefined) out[i][attr] += xp;
  };

  days.forEach((day, i) => {
    const awards = state.habitAwards?.[day] ?? {};
    for (const hid of Object.keys(state.habitLogs[day] ?? {})) {
      const paid = awards[hid];
      // Checks from before rewards were recorded pay the habit's current XP.
      const habit = habitById.get(hid);
      const attr = paid?.attribute ?? habit?.attribute;
      const xp = paid?.xp ?? habit?.xpPerCheck ?? 0;
      if (attr) out[i][attr] += xp;
    }
  });
  for (const q of state.quests) add(q.completedAt, q.attribute, q.minutes);
  for (const s of state.training) add(s.at, s.attribute, s.minutes);
  return out;
}

/** XP per attribute earned in the week starting `weekStart` (habits, quests, focus, workouts). */
export function weekXp(state: GritState, weekStart: string): Record<Attribute, number> {
  const out = zero();
  for (const day of weekXpByDay(state, weekStart)) for (const a of ATTRIBUTES) out[a] += day[a];
  return out;
}

const sum = (r: Record<Attribute, number>) => ATTRIBUTES.reduce((n, a) => n + r[a], 0);

export function weekReview(
  state: GritState,
  weekStart: string,
  today: string = todayKey(),
): WeekReview {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const start = new Date(weekStart + "T00:00:00").getTime();
  const end = new Date(addDays(weekStart, 7) + "T00:00:00").getTime();
  const byDay = weekXpByDay(state, weekStart);
  const prevByDay = weekXpByDay(state, addDays(weekStart, -7));
  const xp = zero();
  const prevXp = zero();
  for (const a of ATTRIBUTES) {
    for (const d of byDay) xp[a] += d[a];
    for (const d of prevByDay) prevXp[a] += d[a];
  }

  const habits: HabitWeek[] = [...state.habits]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .filter((h) => !h.createdAt || todayKey(new Date(h.createdAt)) <= days[6])
    .map((h) => {
      const s = scheduleOf(h);
      const born = h.createdAt ? todayKey(new Date(h.createdAt)) : "";
      const marks = days.map((d): DayMark => {
        if (state.habitLogs[d]?.[h.id]) return "done";
        if (d > today || d < born) return "future";
        if (state.frozenDays?.[d]?.[h.id]) return "frozen";
        if (s.kind === "weekly" || !isScheduledOn(h, d)) return "rest";
        // Today isn't missed yet.
        return d === today ? "future" : "missed";
      });
      const kept = marks.filter((m) => m === "done").length;
      if (s.kind === "weekly") {
        return {
          id: h.id,
          name: h.name,
          attribute: h.attribute,
          days: marks,
          kept,
          expected: s.times,
          target: s.times,
        };
      }
      const expected = days.filter(
        (d, i) =>
          d >= born &&
          d <= today &&
          isScheduledOn(h, d) &&
          marks[i] !== "frozen" &&
          (d < today || marks[i] === "done"),
      ).length;
      return { id: h.id, name: h.name, attribute: h.attribute, days: marks, kept, expected };
    });

  let kept = 0;
  let expected = 0;
  for (const h of habits) {
    kept += Math.min(h.kept, h.expected);
    expected += h.expected;
  }

  const perfect = days.map((d, i) => {
    if (d > today) return false;
    const due = habits.filter(
      (h) => h.target === undefined && (h.days[i] === "done" || h.days[i] === "missed"),
    );
    return due.length > 0 && due.every((h) => h.days[i] === "done");
  });
  const perfectDays = perfect.filter(Boolean).length;

  const best = state.habits.reduce<WeekReview["best"]>((b, h) => {
    if (h.streak <= 0 || (b && b.streak >= h.streak)) return b;
    return { name: h.name, streak: h.streak, weekly: scheduleOf(h).kind === "weekly" };
  }, null);

  const totalXp = sum(xp);
  const neglected =
    totalXp > 0 ? ATTRIBUTES.reduce((lo, a) => (xp[a] < xp[lo] ? a : lo), ATTRIBUTES[0]) : null;

  return {
    weekStart,
    days,
    xp,
    totalXp,
    prevXp,
    prevTotalXp: sum(prevXp),
    questsDone: state.quests.filter(
      (q) => q.completedAt && q.completedAt >= start && q.completedAt < end,
    ).length,
    kept,
    expected,
    rate: expected > 0 ? kept / expected : null,
    perfectDays,
    perfect,
    dailyXp: byDay.map(sum),
    prevDailyXp: prevByDay.map(sum),
    habits,
    best,
    neglected,
  };
}

/** The week the review opens on: last week on a Monday (it just ended), otherwise this week. */
export function defaultReviewWeek(today: string = todayKey()): string {
  const d = new Date(today + "T12:00:00");
  const monday = addDays(today, -((d.getDay() + 6) % 7));
  return d.getDay() === 1 ? addDays(monday, -7) : monday;
}
