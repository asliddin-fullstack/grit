import { beforeEach, describe, expect, it } from "vitest";
import { grit, PUSH_XP, workoutXp } from "../store";

const workout = (id: string, sets = 10) => ({
  id,
  title: `W${id}`,
  performedAt: "2026-12-23T10:00:00",
  sets,
});

describe("connected app workouts", () => {
  beforeEach(() => {
    grit.resetAll();
    grit.setIntegration("lyfta", {
      key: "k",
      connectedAt: 0,
      since: "2026-12-01",
      imported: [],
      count: 0,
    });
  });

  it("sizes the reward by completed sets, capped at 80", () => {
    expect(workoutXp(0)).toBe(20);
    expect(workoutXp(10)).toBe(40);
    expect(workoutXp(100)).toBe(80);
  });

  it("pays STR XP, coins and a training entry once per workout", () => {
    const before = grit.getState();
    const r1 = grit.importWorkouts("lyfta", [workout("1"), workout("2", 0)]);
    expect(r1).toEqual({ count: 2, xp: 60 });
    const s = grit.getState();
    expect(s.hero.xp.str - before.hero.xp.str).toBe(60);
    expect(s.training.length - before.training.length).toBe(2);
    expect(s.settings.integrations?.lyfta?.count).toBe(2);
    const coins = (c: typeof s.coins) => c.gold * 1000 + c.silver * 100 + c.bronze;
    expect(coins(s.coins)).toBeGreaterThan(coins(before.coins));

    const r2 = grit.importWorkouts("lyfta", [workout("1"), workout("3")]);
    expect(r2.count).toBe(1);
    expect(grit.getState().hero.xp.str - before.hero.xp.str).toBe(100);
  });

  it("does nothing when the app isn't connected", () => {
    grit.setIntegration("lyfta", null);
    expect(grit.importWorkouts("lyfta", [workout("9")])).toEqual({ count: 0, xp: 0 });
  });
});

describe("GitHub pushes", () => {
  beforeEach(() => {
    grit.resetAll();
    grit.setIntegration("github", {
      key: "octocat",
      connectedAt: 0,
      since: "2026-12-01",
      imported: [],
      count: 0,
    });
  });

  it("pays INT XP once per push", () => {
    const r = grit.importWorkouts("github", [workout("gh-1", 1), workout("gh-1", 1)]);
    expect(r).toEqual({ count: 1, xp: PUSH_XP });
    const s = grit.getState();
    expect(s.hero.xp.int).toBe(PUSH_XP);
    expect(s.hero.xp.str).toBe(0);
    expect(s.training.at(-1)?.attribute).toBe("int");
  });
});
