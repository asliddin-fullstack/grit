import { describe, expect, it } from "vitest";
import { aegis } from "../store";

describe("store smoke", () => {
  it("loads initial state", () => {
    expect(aegis.getState().hero.xp.str).toBe(0);
  });
});

describe("ranks", () => {
  it("rank names follow the Grit ladder", async () => {
    const { rankForLevel } = await import("../leveling");
    expect(rankForLevel(1).name).toBe("Rookie");
    expect(rankForLevel(11).name).toBe("Apprentice");
    expect(rankForLevel(61).name).toBe("Grandmaster");
    expect(rankForLevel(100).name).toBe("Legend");
    expect(rankForLevel(150).name).toBe("Legend");
    expect(rankForLevel(0).name).toBe("Rookie");
  });

  it("keeps the old rank trophy ids so earned trophies survive the rename", async () => {
    const { TROPHY_INDEX } = await import("../trophies");
    const ids = [...TROPHY_INDEX.keys()].filter((id) => id.startsWith("rank-"));
    expect(ids).toEqual([
      "rank-herald",
      "rank-guardian",
      "rank-crusader",
      "rank-archon",
      "rank-legend",
      "rank-ancient",
      "rank-divine",
      "rank-immortal",
    ]);
    expect(TROPHY_INDEX.get("rank-herald")?.title).toBe("Promoted: Rookie");
  });
});

describe("old saved state", () => {
  it("loads old state that still has settings.backup and drops it", () => {
    const old = {
      ...aegis.getState(),
      settings: { ...aegis.getState().settings, backup: { schedule: "daily", encrypt: false } },
    };
    aegis.replaceState(old as unknown as Parameters<typeof aegis.replaceState>[0]);
    const settings = aegis.getState().settings as unknown as Record<string, unknown>;
    expect("backup" in settings).toBe(false);
    expect(aegis.getState().settings.theme).toBe(old.settings.theme);
  });
});
