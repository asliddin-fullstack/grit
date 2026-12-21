// Daily + monthly rollover.
import { aegis, todayKey } from "./store";
import type { DailySnapshot, MonthlySnapshot } from "./types";
import { computeMonthlySnapshot as computeMonthlySnap } from "./snapshots";

function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + n);
  return todayKey(dt);
}

function monthKey(date: string) {
  return date.slice(0, 7);
}

function computeMonthlySnapshot(month: string): MonthlySnapshot {
  return computeMonthlySnap(aegis.getState(), month);
}

export function runRollover() {
  const state = aegis.getState();
  const today = todayKey();
  const last = state.lastRolloverDate;
  if (last === today) return;

  const snapshots: DailySnapshot[] = [...state.dailySnapshots];
  const startDate = last ? addDays(last, 1) : addDays(today, -7);
  let cursor = startDate;
  let guard = 0;
  while (cursor < today && guard < 60) {
    const log = state.habitLogs[cursor] ?? {};
    const completed = state.habits.filter((h) => log[h.id]).map((h) => h.id);
    const missed = state.habits.filter((h) => !log[h.id]).map((h) => h.id);
    if (!snapshots.find((s) => s.date === cursor)) {
      snapshots.push({ date: cursor, completedHabitIds: completed, missedHabitIds: missed });
    }
    cursor = addDays(cursor, 1);
    guard++;
  }

  const yesterday = addDays(today, -1);
  const habits = state.habits.map((h) => {
    if (!h.lastCheckedDate) return h;
    if (h.lastCheckedDate === today || h.lastCheckedDate === yesterday) return h;
    if (h.streak === 0) return h;
    return { ...h, streak: 0 };
  });

  // Monthly snapshot when month changed
  let monthlySnapshots = state.monthlySnapshots;
  if (last) {
    const prevMonth = monthKey(last);
    const curMonth = monthKey(today);
    if (prevMonth !== curMonth && !monthlySnapshots.find((m) => m.month === prevMonth)) {
      monthlySnapshots = [...monthlySnapshots, computeMonthlySnapshot(prevMonth)];
    }
  }

  aegis.applyRollover({
    habits,
    dailySnapshots: snapshots.slice(-90),
    monthlySnapshots: monthlySnapshots.slice(-36),
    lastRolloverDate: today,
  });
}

let rolloverStarted = false;

/** Runs the rollover now; the first call also schedules it on tab focus and every 10 minutes. */
export function startRollover() {
  if (typeof window === "undefined") return;
  runRollover();
  if (rolloverStarted) return;
  rolloverStarted = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") runRollover();
  });
  window.setInterval(runRollover, 10 * 60 * 1000);
}

export function missedYesterdayHabitIds(): string[] {
  const state = aegis.getState();
  const yesterday = addDays(todayKey(), -1);
  const snap = state.dailySnapshots.find((s) => s.date === yesterday);
  if (snap) return snap.missedHabitIds;
  const log = state.habitLogs[yesterday] ?? {};
  return state.habits.filter((h) => !log[h.id]).map((h) => h.id);
}

export { computeMonthlySnapshot };
