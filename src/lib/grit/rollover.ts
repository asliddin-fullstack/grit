// Daily + monthly rollover.
import { grit, todayKey } from "./store";
import type { DailySnapshot, MonthlySnapshot } from "./types";
import { computeMonthlySnapshot as computeMonthlySnap } from "./snapshots";
import { applyFreezes, computeStreak, missedOn } from "./schedule";
import { toast } from "sonner";
import { tNow } from "@/lib/i18n";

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
  return computeMonthlySnap(grit.getState(), month);
}

export function runRollover() {
  const state = grit.getState();
  const today = todayKey();
  const last = state.lastRolloverDate;
  if (last === today) return;

  const snapshots: DailySnapshot[] = [...state.dailySnapshots];
  const startDate = last ? addDays(last, 1) : addDays(today, -7);
  const pastDays: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor < today && guard < 60) {
    pastDays.push(cursor);
    cursor = addDays(cursor, 1);
    guard++;
  }

  // Streak freezes cover missed days first (only for days since the last run on this device).
  const freezeRun = applyFreezes(
    state.habits,
    state.habitLogs,
    state.frozenDays ?? {},
    state.streakFreezes ?? 0,
    last ? pastDays : [],
  );

  for (const day of pastDays) {
    const log = state.habitLogs[day] ?? {};
    const completed = state.habits.filter((h) => log[h.id]).map((h) => h.id);
    const missed = missedOn(state.habits, state.habitLogs, day).filter(
      (id) => !freezeRun.frozen[day]?.[id],
    );
    if (!snapshots.find((s) => s.date === day)) {
      snapshots.push({ date: day, completedHabitIds: completed, missedHabitIds: missed });
    }
  }

  const habits = state.habits.map((h) => {
    const next = computeStreak(h, state.habitLogs, freezeRun.frozen, today);
    return next.streak === h.streak && next.lastCheckedDate === h.lastCheckedDate
      ? h
      : { ...h, ...next };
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

  grit.applyRollover({
    habits,
    dailySnapshots: snapshots.slice(-90),
    monthlySnapshots: monthlySnapshots.slice(-36),
    lastRolloverDate: today,
    frozenDays: freezeRun.frozen,
    streakFreezes: freezeRun.freezes,
  });
  if (freezeRun.used.length > 0) {
    const names = [
      ...new Set(freezeRun.used.map((u) => state.habits.find((h) => h.id === u.habitId)?.name)),
    ]
      .filter(Boolean)
      .join(", ");
    toast(tNow("freeze.used", { n: freezeRun.used.length, names }), { icon: "🧊" });
  }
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
  const state = grit.getState();
  const yesterday = addDays(todayKey(), -1);
  const snap = state.dailySnapshots.find((s) => s.date === yesterday);
  if (snap) return snap.missedHabitIds;
  return missedOn(state.habits, state.habitLogs, yesterday);
}

export { computeMonthlySnapshot };
