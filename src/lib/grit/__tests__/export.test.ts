import { describe, expect, it } from "vitest";
import { exportJson, habitsCsv } from "../export";
import { DEFAULT_SETTINGS, type GritState } from "../types";

const state = {
  hero: { name: "A", xp: { str: 0, agi: 0, int: 0, vit: 0, cha: 0 } },
  habits: [
    { id: "h1", name: "Read, then sleep", attribute: "int", xpPerCheck: 10, streak: 0 },
    { id: "h2", name: "=SUM(A1)", attribute: "vit", xpPerCheck: 5, streak: 0 },
  ],
  habitLogs: { "2026-12-02": { h2: true }, "2026-12-01": { h1: true, gone: true } },
  habitAwards: { "2026-12-01": { h1: { xp: 12, attribute: "int", tier: "bronze", amount: 1 } } },
  settings: {
    ...DEFAULT_SETTINGS,
    integrations: {
      lyfta: { key: "secret-key", connectedAt: 1, since: "2026-01-01", imported: [], count: 0 },
    },
  },
} as unknown as GritState;

describe("data export", () => {
  it("never includes connected-app keys", () => {
    const json = exportJson(state);
    expect(json).not.toContain("secret-key");
    expect(JSON.parse(json).settings.integrations.lyfta.since).toBe("2026-01-01");
  });

  it("writes one CSV row per check, oldest first, safely quoted", () => {
    const lines = habitsCsv(state).trim().split("\n");
    expect(lines[0]).toBe("date,habit,attribute,xp,coins,coin_tier");
    expect(lines[1]).toBe('2026-12-01,"Read, then sleep",INT,12,1,bronze');
    expect(lines[2]).toBe("2026-12-01,(deleted habit),,0,0,");
    expect(lines[3]).toBe("2026-12-02,'=SUM(A1),VIT,5,0,");
  });
});
