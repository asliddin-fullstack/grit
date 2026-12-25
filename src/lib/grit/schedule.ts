// Habit schedules, streaks and streak freezes. Pure: no store imports.
import { todayKey } from "./store-keys";
import type { Habit, HabitLog, HabitSchedule, QuestRepeat } from "./types";
import type { TFunction } from "@/lib/i18n";

/** Days a streak freeze covered, by date then habit id. */
export type FrozenDays = Record<string, Record<string, true>>;

/** Most freezes a hero can hold at once. */
export const MAX_FREEZES = 3;

export function scheduleOf(h: Pick<Habit, "schedule">): HabitSchedule {
  const s = h.schedule;
  if (s?.kind === "days" && s.days.length > 0 && s.days.length < 7) return s;
  if (s?.kind === "weekly" && s.times >= 1 && s.times <= 6) return s;
  return { kind: "daily" };
}

function parse(date: string): Date {
  return new Date(date + "T12:00:00");
}

export function addDays(date: string, n: number): string {
  const d = parse(date);
  d.setDate(d.getDate() + n);
  return todayKey(d);
}

/** Monday of the week that holds `date`. */
export function weekOf(date: string): string {
  const d = parse(date);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return todayKey(d);
}

/** Whether the habit expects a check on this day. "N times a week" habits can be done any day. */
export function isScheduledOn(h: Pick<Habit, "schedule">, date: string): boolean {
  const s = scheduleOf(h);
  return s.kind === "days" ? s.days.includes(parse(date).getDay()) : true;
}

/** Checks in the Monday–Sunday week of `date`, up to and including `upTo` (default: the whole week). */
export function weekChecks(habitId: string, logs: HabitLog, date: string, upTo?: string): number {
  const start = weekOf(date);
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const day = addDays(start, i);
    if (upTo && day > upTo) break;
    if (logs[day]?.[habitId]) n++;
  }
  return n;
}

/** Whether the habit belongs on the list for `date`. */
export function isDueOn(h: Pick<Habit, "id" | "schedule">, logs: HabitLog, date: string): boolean {
  const s = scheduleOf(h);
  if (s.kind !== "weekly") return isScheduledOn(h, date);
  // A weekly habit stays on the list until the week's target is met (and on the day it was met).
  return !!logs[date]?.[h.id] || weekChecks(h.id, logs, date) < s.times;
}

/**
 * The current streak. Daily and weekday habits count checked days in a row: days the habit
 * isn't scheduled (and frozen days) are skipped without breaking it. "N times a week" habits
 * count weeks in a row that met the target. An unfinished today (or this week) never breaks it.
 */
export function computeStreak(
  h: Pick<Habit, "id" | "schedule">,
  logs: HabitLog,
  frozen: FrozenDays | undefined,
  today: string,
): { streak: number; lastCheckedDate?: string } {
  const s = scheduleOf(h);
  let lastCheckedDate: string | undefined;
  let streak = 0;

  if (s.kind === "weekly") {
    let week = weekOf(today);
    for (let i = 0; i < 520; i++) {
      const n = weekChecks(h.id, logs, week, today);
      if (!lastCheckedDate && n > 0) {
        for (let d = 6; d >= 0; d--) {
          const day = addDays(week, d);
          if (day <= today && logs[day]?.[h.id]) {
            lastCheckedDate = day;
            break;
          }
        }
      }
      if (n >= s.times) streak++;
      else if (i > 0) break; // the current week is still in progress
      week = addDays(week, -7);
    }
    return { streak, lastCheckedDate };
  }

  let day = logs[today]?.[h.id] ? today : addDays(today, -1);
  for (let i = 0; i < 3650; i++) {
    if (logs[day]?.[h.id]) {
      streak++;
      lastCheckedDate ??= day;
    } else if (!frozen?.[day]?.[h.id] && isScheduledOn(h, day)) break;
    day = addDays(day, -1);
  }
  return { streak, lastCheckedDate };
}

/**
 * Spends streak freezes on missed days, oldest first. A freeze covers a scheduled, unchecked
 * day of a daily or weekday habit whose streak was still alive going into that day.
 */
export function applyFreezes(
  habits: Habit[],
  logs: HabitLog,
  frozen: FrozenDays,
  freezes: number,
  days: string[],
): { frozen: FrozenDays; freezes: number; used: { habitId: string; date: string }[] } {
  const out: FrozenDays = { ...frozen };
  const used: { habitId: string; date: string }[] = [];
  let left = freezes;
  for (const day of [...days].sort()) {
    for (const h of habits) {
      if (left <= 0) break;
      if (scheduleOf(h).kind === "weekly") continue;
      if (h.createdAt && todayKey(new Date(h.createdAt)) >= day) continue;
      if (!isScheduledOn(h, day) || logs[day]?.[h.id] || out[day]?.[h.id]) continue;
      if (computeStreak(h, logs, out, day).streak === 0) continue;
      out[day] = { ...(out[day] ?? {}), [h.id]: true };
      left--;
      used.push({ habitId: h.id, date: day });
    }
  }
  return { frozen: out, freezes: left, used };
}

/** Habits expected on `date` that weren't checked (weekly ones are never "missed" on a day). */
export function missedOn(habits: Habit[], logs: HabitLog, date: string): string[] {
  return habits
    .filter((h) => scheduleOf(h).kind !== "weekly" && isScheduledOn(h, date) && !logs[date]?.[h.id])
    .map((h) => h.id);
}

/** Weekdays Monday first; values are Date.getDay() numbers (0 = Sunday). */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

export function weekdayName(day: number, lang: string, width: "short" | "narrow" = "short") {
  // 2026-12-06 was a Sunday, so 6 + day lands on the right weekday.
  const d = new Date(2026, 11, 6 + day, 12);
  try {
    return new Intl.DateTimeFormat(lang, { weekday: width }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en", { weekday: width }).format(d);
  }
}

/** "Every day", "Mon · Wed · Fri" or "3× a week". */
export function scheduleText(
  schedule: HabitSchedule | undefined,
  t: TFunction,
  lang: string,
): string {
  if (schedule?.kind === "weekly") return t("sched.timesN", { n: schedule.times });
  if (schedule?.kind === "days" && schedule.days.length > 0 && schedule.days.length < 7) {
    return WEEK.filter((d) => schedule.days.includes(d))
      .map((d) => weekdayName(d, lang))
      .join(" · ");
  }
  return t("sched.daily");
}

/**
 * The next due date of a repeating quest: one period after its due date, moved on until it's
 * after today (so finishing a late quest doesn't create one that's already overdue).
 */
export function nextRepeatDate(from: string, repeat: QuestRepeat, today: string): string {
  const step = (d: string) => {
    if (repeat === "daily") return addDays(d, 1);
    if (repeat === "weekly") return addDays(d, 7);
    const [y, m, day] = d.split("-").map(Number);
    const last = new Date(y, m + 1, 0).getDate(); // days in the next month
    return todayKey(new Date(y, m, Math.min(day, last), 12));
  };
  let next = step(from);
  for (let i = 0; i < 400 && next <= today; i++) next = step(next);
  return next;
}
