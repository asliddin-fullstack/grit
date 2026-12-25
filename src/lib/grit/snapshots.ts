// Pure snapshot computations. No store imports → safe to import from store.
import { monthKey, todayKey, yearKey } from "./store-keys";
import { isScheduledOn, scheduleOf } from "./schedule";
import type { GritState, MonthlySnapshot, WeeklySnapshot, YearlySnapshot } from "./types";

export function weekStartKey(d: Date = new Date()): string {
  const dt = new Date(d);
  const day = dt.getDay();
  const diff = (day + 6) % 7; // Monday
  dt.setDate(dt.getDate() - diff);
  return todayKey(dt);
}

function topTagOf(state: GritState, predicate: (ms?: number) => boolean): string | undefined {
  const tagCount = new Map<string, number>();
  state.quests.forEach((q) => {
    if (!predicate(q.completedAt)) return;
    q.tags?.forEach((t) => tagCount.set(t, (tagCount.get(t) ?? 0) + 1));
  });
  let top: string | undefined;
  let n = 0;
  tagCount.forEach((c, t) => {
    if (c > n) {
      n = c;
      top = t;
    }
  });
  return top;
}

function habitRate(state: GritState, days: string[]): number {
  let checks = 0;
  let possible = 0;
  for (const day of days) {
    const log = state.habitLogs[day] ?? {};
    for (const h of state.habits) {
      const s = scheduleOf(h);
      // A weekly habit expects times/7 of a check per day; a weekday habit only its own days.
      const expected = s.kind === "weekly" ? s.times / 7 : isScheduledOn(h, day) ? 1 : 0;
      possible += expected;
      if (log[h.id]) checks += 1;
    }
  }
  return possible > 0 ? Math.min(1, checks / possible) : 0;
}

export function computeWeeklySnapshot(state: GritState, weekStart: string): WeeklySnapshot {
  const start = new Date(weekStart + "T00:00:00").getTime();
  const end = start + 7 * 86400000;
  const inRange = (ms?: number) => !!ms && ms >= start && ms < end;
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    days.push(todayKey(d));
  }
  const questsCompleted = state.quests.filter((q) => inRange(q.completedAt)).length;
  const totalXp =
    state.quests.reduce((s, q) => (inRange(q.completedAt) ? s + q.minutes : s), 0) +
    state.training.reduce((s, t) => (inRange(t.at) ? s + t.minutes : s), 0);
  const moods: number[] = [];
  const moodAvg = moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null;
  return {
    weekStart,
    totalXp,
    questsCompleted,
    habitCheckRate: habitRate(state, days),
    moodAvg,
    trophiesEarned: state.trophies.filter((t) => inRange(t.at)).length,
    topTag: topTagOf(state, inRange),
    savedAt: Date.now(),
  };
}

export function computeMonthlySnapshot(state: GritState, month: string): MonthlySnapshot {
  const inMonth = (ms?: number) => !!ms && monthKey(new Date(ms)) === month;
  const questsCompleted = state.quests.filter((q) => inMonth(q.completedAt)).length;
  const totalXp =
    state.quests.reduce((s, q) => (inMonth(q.completedAt) ? s + q.minutes : s), 0) +
    state.training.reduce((s, t) => (inMonth(t.at) ? s + t.minutes : s), 0);
  const days = Object.keys(state.habitLogs).filter((d) => d.startsWith(month));
  const moods: number[] = [];
  const moodAvg = moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null;
  return {
    month,
    totalXp,
    questsCompleted,
    habitCheckRate: habitRate(state, days),
    moodAvg,
    trophiesEarned: state.trophies.filter((t) => inMonth(t.at)).length,
    topTag: topTagOf(state, inMonth),
  };
}

export function computeYearlySnapshot(state: GritState, year: string): YearlySnapshot {
  const inYear = (ms?: number) => !!ms && yearKey(new Date(ms)) === year;
  const questsCompleted = state.quests.filter((q) => inYear(q.completedAt)).length;
  const totalXp =
    state.quests.reduce((s, q) => (inYear(q.completedAt) ? s + q.minutes : s), 0) +
    state.training.reduce((s, t) => (inYear(t.at) ? s + t.minutes : s), 0);
  const days = Object.keys(state.habitLogs).filter((d) => d.startsWith(year));
  const moods: number[] = [];
  const moodAvg = moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null;
  return {
    year,
    totalXp,
    questsCompleted,
    habitCheckRate: habitRate(state, days),
    moodAvg,
    trophiesEarned: state.trophies.filter((t) => inYear(t.at)).length,
    topTag: topTagOf(state, inYear),
    savedAt: Date.now(),
  };
}
