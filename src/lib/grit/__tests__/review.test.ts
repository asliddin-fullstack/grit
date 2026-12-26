import { describe, expect, it } from "vitest";
import { defaultReviewWeek, weekReview, weekXp } from "../review";
import { DEFAULT_SETTINGS, type GritState, type Habit } from "../types";

// Week of Monday 2026-12-07; "today" is Thursday 2026-12-10.
const MON = "2026-12-07";
const TODAY = "2026-12-10";
const made = new Date("2026-11-01T12:00:00").getTime();
const at = (day: string) => new Date(day + "T15:00:00").getTime();

function state(over: Partial<GritState> = {}): GritState {
  return {
    hero: { name: "A", xp: { str: 0, agi: 0, int: 0, vit: 0, cha: 0 } },
    coins: { gold: 0, silver: 0, bronze: 0 },
    quests: [],
    goals: [],
    shop: [],
    timer: null,
    library: [],
    habits: [],
    habitLogs: {},
    dailyNotes: [],
    training: [],
    trophies: [],
    purchases: [],
    settings: DEFAULT_SETTINGS,
    dailySnapshots: [],
    monthlySnapshots: [],
    weeklySnapshots: [],
    yearlySnapshots: [],
    ...over,
  } as GritState;
}
const h = (id: string, over: Partial<Habit> = {}): Habit => ({
  id,
  name: id,
  attribute: "vit",
  xpPerCheck: 10,
  streak: 0,
  createdAt: made,
  ...over,
});

describe("weekly review", () => {
  it("adds up XP per attribute from habits, quests and sessions in the week only", () => {
    const s = state({
      habits: [h("a")],
      habitLogs: {
        "2026-12-08": { a: true },
        "2026-12-01": { a: true },
        "2026-12-09": { a: true },
      },
      habitAwards: {
        "2026-12-08": { a: { xp: 10, attribute: "vit", tier: "bronze", amount: 1 } },
        "2026-12-01": { a: { xp: 99, attribute: "vit", tier: "bronze", amount: 1 } },
      },
      quests: [
        {
          id: "q",
          title: "Q",
          attribute: "int",
          minutes: 30,
          completedAt: at("2026-12-09"),
        } as never,
      ],
      training: [{ id: "t", name: "Lift", attribute: "str", minutes: 40, at: at(MON) }],
    });
    // 12-09 has no award record (an older check), so it pays the habit's 10 XP.
    expect(weekXp(s, MON)).toEqual({ str: 40, agi: 0, int: 30, vit: 20, cha: 0 });
    const r = weekReview(s, MON, TODAY);
    expect(r.totalXp).toBe(90);
    expect(r.prevTotalXp).toBe(99);
    // The daily split adds up to the week, and the workout lands on Monday.
    expect(r.dailyXp.reduce((a, b) => a + b, 0)).toBe(90);
    expect(r.dailyXp[0]).toBeGreaterThanOrEqual(40);
    expect(r.prevDailyXp.reduce((a, b) => a + b, 0)).toBe(99);
    expect(r.questsDone).toBe(1);
    expect(r.neglected).toBe("agi");
  });

  it("counts kept vs expected days, skipping rest days and today", () => {
    const daily = h("d");
    const mwf = h("m", { schedule: { kind: "days", days: [1, 3, 5] } });
    const s = state({
      habits: [daily, mwf],
      habitLogs: {
        [MON]: { d: true, m: true },
        "2026-12-08": { d: true },
      },
    });
    const r = weekReview(s, MON, TODAY);
    const [d, m] = r.habits;
    expect(d.days).toEqual(["done", "done", "missed", "future", "future", "future", "future"]);
    expect([d.kept, d.expected]).toEqual([2, 3]);
    expect(m.days.slice(0, 4)).toEqual(["done", "rest", "missed", "rest"]);
    expect([m.kept, m.expected]).toEqual([1, 2]);
    expect(r.rate).toBeCloseTo(3 / 5);
    expect(r.perfectDays).toBe(2);
    expect(r.perfect.slice(0, 3)).toEqual([true, true, false]);
  });

  it("opens on last week on Mondays, this week otherwise", () => {
    expect(defaultReviewWeek("2026-12-14")).toBe(MON);
    expect(defaultReviewWeek("2026-12-13")).toBe(MON);
    expect(defaultReviewWeek(TODAY)).toBe(MON);
  });
});
