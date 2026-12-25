import { describe, expect, it } from "vitest";
import { hudChanges, hudScale, hudStats, type HudStat } from "../hud";
import { xpForLevel } from "../leveling";

const stat = (level: number, into: number): HudStat => ({
  attr: "str",
  level,
  into,
  need: 100,
  pct: into,
});

describe("hud", () => {
  it("reads the five attributes in order", () => {
    const hero = { name: "A", xp: { str: xpForLevel(3), agi: 0, int: 0, vit: 0, cha: 0 } };
    const s = hudStats(hero);
    expect(s.map((x) => x.attr)).toEqual(["str", "agi", "int", "vit", "cha"]);
    expect(s[0].level).toBe(3);
  });

  it("rounds the scale up to a multiple of 5, never below 5", () => {
    expect(hudScale([1, 2])).toBe(5);
    expect(hudScale([5])).toBe(5);
    expect(hudScale([6, 3])).toBe(10);
    expect(hudScale([])).toBe(5);
  });

  it("tells level-ups from plain XP gains", () => {
    const prev = [stat(2, 10), stat(4, 50), stat(1, 0)];
    const next = [stat(3, 0), stat(4, 70), stat(1, 0)];
    expect(hudChanges(prev, next)).toEqual([
      { index: 0, kind: "level" },
      { index: 1, kind: "xp" },
    ]);
  });
});
