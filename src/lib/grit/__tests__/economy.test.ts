import { beforeEach, describe, expect, it } from "vitest";
import { grit, recomputeStreak, todayKey } from "../store";
import { habitReward, questReward } from "../rewards";
import { TROPHY_INDEX } from "../trophies";
import { xpForLevel } from "../leveling";
import type { GritState } from "../types";

function dayKey(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return todayKey(d);
}

function addHabit(over: Partial<Parameters<typeof grit.addHabit>[0]> = {}) {
  grit.addHabit({
    name: "h",
    attribute: "str",
    xpPerCheck: 10,
    coinReward: { tier: "bronze", amount: 2 },
    ...over,
  });
  const hs = grit.getState().habits;
  return hs[hs.length - 1];
}

function snapshot() {
  const s = grit.getState();
  return { xp: { ...s.hero.xp }, coins: { ...s.coins } };
}

beforeEach(() => {
  grit.resetAll();
});

describe("level-up gold", () => {
  it("toggling across a level boundary repeatedly does not mint gold", () => {
    const h = addHabit({ xpPerCheck: 10 });
    // put hero 5 xp short of level 2
    const s = grit.getState();
    grit.replaceState({
      ...s,
      hero: { ...s.hero, xp: { ...s.hero.xp, str: xpForLevel(2) - 5 } },
      levelRewardedUpTo: 1,
    });
    const before = snapshot();
    // check -> +1 gold once
    grit.toggleHabit(h.id);
    const afterFirst = grit.getState().coins.gold;
    expect(afterFirst).toBe(before.coins.gold + 1);
    for (let i = 0; i < 3; i++) {
      expect(grit.toggleHabit(h.id).ok).toBe(true); // uncheck
      expect(grit.toggleHabit(h.id).ok).toBe(true); // check
    }
    expect(grit.getState().coins.gold).toBe(afterFirst);
    grit.toggleHabit(h.id); // uncheck
    const end = snapshot();
    // The level-up gold is intentionally kept (high-water-mark design): the +1 from the
    // first crossing is paid once and never clawed back on uncheck.
    expect(grit.getState().coins.gold).toBe(before.coins.gold + 1);
    expect(end.xp).toEqual(before.xp);
    expect(end.coins.silver).toBe(before.coins.silver);
    expect(end.coins.bronze).toBe(before.coins.bronze);
  });
});

describe("refunds", () => {
  it("refuses uncheck when the refund cannot be covered", () => {
    const h = addHabit({ coinReward: { tier: "bronze", amount: 2 } });
    grit.toggleHabit(h.id);
    grit.addCoin("bronze", -grit.getState().coins.bronze); // spend everything
    const before = snapshot();
    const r = grit.toggleHabit(h.id);
    expect(r.ok).toBe(false);
    expect(r.reason).toBeTruthy();
    expect(snapshot()).toEqual(before);
    expect(grit.getState().habitLogs[todayKey()]?.[h.id]).toBe(true);
  });

  it("refunds what was paid even if the habit reward was edited", () => {
    const h = addHabit({ xpPerCheck: 10, coinReward: { tier: "bronze", amount: 2 } });
    const before = snapshot();
    grit.toggleHabit(h.id);
    grit.updateHabit(h.id, { xpPerCheck: 50, coinReward: { tier: "silver", amount: 9 } });
    expect(grit.toggleHabit(h.id).ok).toBe(true);
    const end = snapshot();
    expect(end.xp).toEqual(before.xp);
    expect(end.coins).toEqual(before.coins);
  });

  it("refunds XP to the attribute that was credited even if the habit attribute changed", () => {
    const h = addHabit({ attribute: "str", xpPerCheck: 10 });
    const before = snapshot();
    grit.toggleHabit(h.id);
    grit.updateHabit(h.id, { attribute: "int" });
    expect(grit.toggleHabit(h.id).ok).toBe(true);
    expect(snapshot().xp).toEqual(before.xp);
  });

  it("legacy awards without attribute fall back to the current attribute", () => {
    const h = addHabit({ attribute: "str", xpPerCheck: 10 });
    grit.toggleHabit(h.id);
    const s = grit.getState();
    const day = todayKey();
    const { attribute: _a, ...legacy } = s.habitAwards![day][h.id];
    void _a;
    grit.replaceState({ ...s, habitAwards: { [day]: { [h.id]: legacy } } });
    expect(grit.toggleHabit(h.id).ok).toBe(true);
    expect(grit.getState().hero.xp.str).toBe(0);
  });

  it("deleteHabit drops its awards", () => {
    const a = addHabit({ name: "a" });
    const b = addHabit({ name: "b" });
    grit.toggleHabit(a.id);
    grit.toggleHabit(b.id);
    grit.deleteHabit(a.id);
    const day = grit.getState().habitAwards?.[todayKey()] ?? {};
    expect(day[a.id]).toBeUndefined();
    expect(day[b.id]).toBeDefined();
  });

  it("deletes empty day logs on uncheck", () => {
    const h = addHabit();
    grit.toggleHabit(h.id);
    grit.toggleHabit(h.id);
    expect(grit.getState().habitLogs[todayKey()]).toBeUndefined();
    expect(grit.getState().habitAwards?.[todayKey()]).toBeUndefined();
  });
});

describe("rewards display == payout", () => {
  it("amount 0 pays 0", () => {
    const h = addHabit({ coinReward: { tier: "bronze", amount: 0 } });
    expect(habitReward(h)).toEqual({ tier: "bronze", amount: 0 });
    const b = grit.getState().coins.bronze;
    grit.toggleHabit(h.id);
    expect(grit.getState().coins.bronze).toBe(b);
  });
  it("fallbacks", () => {
    const h = addHabit();
    expect(habitReward({ ...h, coinReward: undefined })).toEqual({ tier: "bronze", amount: 1 });
    expect(
      questReward({
        id: "q",
        title: "t",
        attribute: "str",
        tier: "gold",
        minutes: 1,
        createdAt: 0,
      }),
    ).toEqual({ tier: "gold", amount: 1 });
  });
});

describe("streaks", () => {
  it("backfill yesterday then check today gives 2", () => {
    const h = addHabit();
    grit.toggleHabit(h.id, dayKey(-1));
    grit.toggleHabit(h.id);
    expect(grit.getState().habits.find((x) => x.id === h.id)?.streak).toBe(2);
  });
  it("unchecking yesterday recomputes", () => {
    const h = addHabit();
    grit.toggleHabit(h.id, dayKey(-1));
    grit.toggleHabit(h.id);
    grit.toggleHabit(h.id, dayKey(-1));
    expect(grit.getState().habits.find((x) => x.id === h.id)?.streak).toBe(1);
  });
  it("recomputeStreak keeps streak alive when today unchecked", () => {
    const logs = { [dayKey(-1)]: { a: true as const }, [dayKey(-2)]: { a: true as const } };
    expect(recomputeStreak(logs, "a", todayKey())).toEqual({
      streak: 2,
      lastCheckedDate: dayKey(-1),
    });
  });
});

describe("perfect week trophy", () => {
  const def = TROPHY_INDEX.get("habit-perfect-week")!;
  function stateWith(days: number[], habits = ["a"]): GritState {
    const s = grit.getState();
    const logs: GritState["habitLogs"] = {};
    for (const d of days)
      logs[dayKey(d)] = Object.fromEntries(habits.map((h) => [h, true as const]));
    return {
      ...s,
      habits: habits.map((id) => ({
        ...s.habits[0],
        id,
        name: id,
        attribute: "str",
        xpPerCheck: 1,
        streak: 0,
      })) as GritState["habits"],
      habitLogs: logs,
    };
  }
  it("requires 7 consecutive days", () => {
    expect(def.check(stateWith([-6, -5, -4, -3, -2, -1, 0]))).toBe(true);
    expect(def.check(stateWith([-20, -5, -4, -3, -2, -1, 0]))).toBe(false);
  });
});

describe("books", () => {
  function addBook() {
    grit.addBook({ title: "b", totalPages: 100, attribute: "int", xpPerPage: 1 });
    return grit.getState().library[0];
  }
  it("cannot re-farm pages after lowering pagesRead", () => {
    const b = addBook();
    grit.logPages(b.id, 30);
    const after = snapshot();
    grit.updateBook(b.id, { pagesRead: 0 });
    grit.logPages(b.id, 30);
    expect(snapshot()).toEqual(after);
  });
  it("finish silver pays once", () => {
    const b = addBook();
    grit.logPages(b.id, 100);
    const silver = grit.getState().coins.silver;
    grit.updateBook(b.id, { pagesRead: 90, finishedAt: undefined });
    grit.logPages(b.id, 10);
    expect(grit.getState().coins.silver).toBe(silver);
  });
  it("legacy book without marks does not re-pay existing pages", () => {
    const b = addBook();
    grit.updateBook(b.id, { pagesRead: 40 });
    const before = snapshot();
    grit.logPages(b.id, 10);
    expect(grit.getState().hero.xp.int).toBe(before.xp.int + 10);
  });
});

describe("undo after checking a habit", () => {
  it("checking then un-checking restores XP, coins, streak and the log exactly", () => {
    const h = addHabit({ xpPerCheck: 10, coinReward: { tier: "silver", amount: 3 } });
    // An existing streak: checked yesterday.
    grit.toggleHabit(h.id, dayKey(-1));
    const before = snapshot();
    const habitBefore = grit.getState().habits.find((x) => x.id === h.id)!;
    expect(grit.toggleHabit(h.id).ok).toBe(true); // check (what the Undo toast reverses)
    expect(grit.toggleHabit(h.id).ok).toBe(true); // undo
    expect(snapshot()).toEqual(before);
    const habitAfter = grit.getState().habits.find((x) => x.id === h.id)!;
    expect(habitAfter.streak).toBe(habitBefore.streak);
    expect(grit.getState().habitLogs[todayKey()]?.[h.id]).toBeUndefined();
  });
});

describe("beginner tour flag", () => {
  it("a brand-new hero has not seen the tour", () => {
    grit.replaceState({} as GritState);
    expect(grit.getState().settings.tourSeen).toBeUndefined();
  });
  it("an existing hero with habits is treated as having seen it", () => {
    const h = addHabit();
    grit.replaceState({ habits: [h] } as unknown as GritState);
    expect(grit.getState().settings.tourSeen).toBe(true);
  });
  it("an explicit choice is kept", () => {
    const h = addHabit();
    grit.replaceState({ habits: [h], settings: { tourSeen: false } } as unknown as GritState);
    expect(grit.getState().settings.tourSeen).toBe(false);
  });
});
