import { describe, expect, it } from "vitest";
import {
  applyFreezes,
  computeStreak,
  isDueOn,
  isScheduledOn,
  missedOn,
  nextRepeatDate,
  weekChecks,
} from "../schedule";
import type { Habit, HabitLog } from "../types";

// 2026-12-07 is a Monday.
const MON = "2026-12-07";
const habit = (over: Partial<Habit> = {}): Habit => ({
  id: "h",
  name: "Gym",
  attribute: "str",
  xpPerCheck: 10,
  streak: 0,
  createdAt: new Date("2026-11-01T12:00:00").getTime(),
  ...over,
});
const logOf = (...days: string[]): HabitLog =>
  Object.fromEntries(days.map((d) => [d, { h: true as const }]));

describe("schedules", () => {
  it("weekday habits only expect their own days", () => {
    const h = habit({ schedule: { kind: "days", days: [1, 3, 5] } }); // Mon/Wed/Fri
    expect(isScheduledOn(h, MON)).toBe(true);
    expect(isScheduledOn(h, "2026-12-08")).toBe(false);
    expect(missedOn([h], {}, "2026-12-08")).toEqual([]);
    expect(missedOn([h], {}, "2026-12-09")).toEqual(["h"]);
  });

  it("rest days don't break a weekday streak", () => {
    const h = habit({ schedule: { kind: "days", days: [1, 3, 5] } });
    // Mon, Wed, Fri checked; Saturday today, unchecked and not scheduled.
    const logs = logOf("2026-12-07", "2026-12-09", "2026-12-11");
    expect(computeStreak(h, logs, {}, "2026-12-12")).toEqual({
      streak: 3,
      lastCheckedDate: "2026-12-11",
    });
    // Missing Wednesday breaks it.
    expect(computeStreak(h, logOf("2026-12-07", "2026-12-11"), {}, "2026-12-12").streak).toBe(1);
  });

  it("weekly habits count weeks that met the target", () => {
    const h = habit({ schedule: { kind: "weekly", times: 2 } });
    // Two earlier weeks met (2 checks each), this week has 1 so far.
    const logs = logOf("2026-11-23", "2026-11-25", "2026-11-30", "2026-12-02", "2026-12-08");
    expect(weekChecks("h", logs, "2026-12-09")).toBe(1);
    expect(computeStreak(h, logs, {}, "2026-12-09").streak).toBe(2);
    expect(isDueOn(h, logs, "2026-12-09")).toBe(true);
    const done = { ...logs, "2026-12-09": { h: true as const } };
    expect(computeStreak(h, done, {}, "2026-12-09").streak).toBe(3);
    expect(isDueOn(h, done, "2026-12-10")).toBe(false);
  });

  it("a missing or broken schedule means every day", () => {
    expect(isScheduledOn(habit({ schedule: { kind: "days", days: [] } }), "2026-12-08")).toBe(true);
    expect(isScheduledOn(habit(), "2026-12-08")).toBe(true);
  });
});

describe("streak freezes", () => {
  it("covers a missed day so the streak survives", () => {
    const h = habit();
    const logs = logOf("2026-12-05", "2026-12-06"); // Sat, Sun; Monday missed
    const run = applyFreezes([h], logs, {}, 1, [MON]);
    expect(run.used).toEqual([{ habitId: "h", date: MON }]);
    expect(run.freezes).toBe(0);
    expect(computeStreak(h, logs, run.frozen, "2026-12-08").streak).toBe(2);
    expect(computeStreak(h, logs, {}, "2026-12-08").streak).toBe(0);
  });

  it("isn't spent on dead streaks, rest days or new habits", () => {
    const h = habit();
    expect(applyFreezes([h], {}, {}, 2, [MON]).used).toEqual([]);
    const rest = habit({ schedule: { kind: "days", days: [3] } });
    expect(applyFreezes([rest], logOf("2026-12-02"), {}, 2, [MON]).used).toEqual([]);
    const fresh = habit({ createdAt: new Date(MON + "T09:00:00").getTime() });
    expect(applyFreezes([fresh], logOf("2026-12-06"), {}, 2, [MON]).used).toEqual([]);
  });

  it("runs out after the freezes are gone", () => {
    const h = habit();
    const run = applyFreezes([h], logOf("2026-12-06"), {}, 1, [MON, "2026-12-08"]);
    expect(run.used.length).toBe(1);
    expect(computeStreak(h, logOf("2026-12-06"), run.frozen, "2026-12-09").streak).toBe(0);
  });
});

describe("repeating quests", () => {
  it("moves the due date one period on, past today", () => {
    expect(nextRepeatDate("2026-12-10", "daily", "2026-12-10")).toBe("2026-12-11");
    expect(nextRepeatDate("2026-12-10", "weekly", "2026-12-10")).toBe("2026-12-17");
    // Finished late: skips ahead instead of making an overdue copy.
    expect(nextRepeatDate("2026-12-01", "weekly", "2026-12-10")).toBe("2026-12-15");
  });

  it("keeps the day of month, clamped to short months", () => {
    expect(nextRepeatDate("2026-12-15", "monthly", "2026-12-15")).toBe("2027-01-15");
    expect(nextRepeatDate("2027-01-31", "monthly", "2027-01-31")).toBe("2027-02-28");
  });
});
