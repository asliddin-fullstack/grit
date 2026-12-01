import { beforeEach, describe, expect, it, vi } from "vitest";

const toastMock = vi.hoisted(() => {
  const fn = vi.fn() as ReturnType<typeof vi.fn> & Record<string, ReturnType<typeof vi.fn>>;
  fn.success = vi.fn();
  fn.error = vi.fn();
  fn.message = vi.fn();
  return fn;
});
vi.mock("sonner", () => ({ toast: toastMock }));
const exportVaultMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("../backup", () => ({ exportVault: exportVaultMock }));

import { computeMonthlySnapshot, computeYearlySnapshot } from "../snapshots";
import { monthKey } from "../store-keys";
import { aegis } from "../store";
import { backupTick, previousMonthKey, previousWeekStart, snapshotTick } from "../scheduler";
import type { AegisState, Quest } from "../types";

function quest(completedAt: number, minutes = 30): Quest {
  return {
    id: Math.random().toString(36).slice(2),
    title: "q",
    attribute: "str",
    tier: "bronze",
    minutes,
    createdAt: completedAt,
    completedAt,
    tags: [],
    order: 0,
  };
}

function stateWith(quests: Quest[], trophyAt?: number): AegisState {
  const s = aegis.getState();
  return {
    ...s,
    quests,
    trophies: trophyAt ? [{ id: "first-blood", at: trophyAt }] : [],
  } as AegisState;
}

beforeEach(() => {
  aegis.resetAll();
  aegis.replaceState({ ...aegis.getState(), quests: [], trophies: [] });
  toastMock.mockClear();
  exportVaultMock.mockClear();
});

describe("timezone pin", () => {
  it("runs under America/New_York", () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("America/New_York");
  });
});

describe("local-time month/year keys", () => {
  it("monthKey uses local time", () => {
    expect(monthKey(new Date(2026, 1, 28, 21, 0))).toBe("2026-02");
    expect(monthKey(new Date(2026, 2, 1, 0, 30))).toBe("2026-03");
  });

  it("an event at local 21:00 on Feb 28 (already March in UTC) counts in February", () => {
    const at = new Date(2026, 1, 28, 21, 0).getTime();
    expect(new Date(at).toISOString().slice(0, 7)).toBe("2026-03"); // sanity: UTC disagrees
    const s = stateWith([quest(at)], at);
    expect(computeMonthlySnapshot(s, "2026-02").questsCompleted).toBe(1);
    expect(computeMonthlySnapshot(s, "2026-02").trophiesEarned).toBe(1);
    expect(computeMonthlySnapshot(s, "2026-03").questsCompleted).toBe(0);
    expect(computeMonthlySnapshot(s, "2026-03").trophiesEarned).toBe(0);
  });

  it("an event at local 00:30 on Mar 1 counts in March", () => {
    const at = new Date(2026, 2, 1, 0, 30).getTime();
    const s = stateWith([quest(at)]);
    expect(computeMonthlySnapshot(s, "2026-03").questsCompleted).toBe(1);
    expect(computeMonthlySnapshot(s, "2026-02").questsCompleted).toBe(0);
  });

  it("an event at local 21:00 on Dec 31 counts in that year", () => {
    const at = new Date(2025, 11, 31, 21, 0).getTime();
    const s = stateWith([quest(at)], at);
    expect(computeYearlySnapshot(s, "2025").questsCompleted).toBe(1);
    expect(computeYearlySnapshot(s, "2025").trophiesEarned).toBe(1);
    expect(computeYearlySnapshot(s, "2026").questsCompleted).toBe(0);
  });

  it("saveMonthlySnapshot defaults to the local month", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 1, 28, 21, 0));
    try {
      expect(aegis.saveMonthlySnapshot().month).toBe("2026-02");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("snapshot backfill", () => {
  it("computes the previous completed week and month", () => {
    const wed = new Date(2026, 11, 2, 10, 0); // Wednesday
    expect(previousWeekStart(wed)).toBe("2026-11-23");
    expect(previousMonthKey(wed)).toBe("2026-11");
    expect(previousWeekStart(new Date(2026, 10, 30, 0, 5))).toBe("2026-11-23"); // Monday
    expect(previousMonthKey(new Date(2026, 0, 1, 0, 5))).toBe("2025-12");
  });

  it("creates missing snapshots for the last completed week and month on any tick", () => {
    const inLastWeek = new Date(2026, 10, 25, 12, 0).getTime();
    aegis.replaceState(stateWith([quest(inLastWeek, 40)]));
    snapshotTick(new Date(2026, 11, 2, 10, 0)); // Wednesday morning, not 23:59
    const s = aegis.getState();
    const week = s.weeklySnapshots.find((w) => w.weekStart === "2026-11-23");
    expect(week?.questsCompleted).toBe(1);
    expect(week?.totalXp).toBe(40);
    const month = s.monthlySnapshots.find((m) => m.month === "2026-11");
    expect(month?.questsCompleted).toBe(1);
    expect(s.weeklySnapshots.some((w) => w.weekStart === "2026-11-30")).toBe(false);
  });

  it("does not duplicate snapshots on later ticks", () => {
    snapshotTick(new Date(2026, 11, 2, 10, 0));
    snapshotTick(new Date(2026, 11, 2, 10, 1));
    snapshotTick(new Date(2026, 11, 3, 9, 0));
    const s = aegis.getState();
    expect(s.weeklySnapshots.filter((w) => w.weekStart === "2026-11-23")).toHaveLength(1);
    expect(s.monthlySnapshots.filter((m) => m.month === "2026-11")).toHaveLength(1);
  });
});

describe("auto-backup reminder", () => {
  it("shows a persistent toast with a Download action instead of downloading", async () => {
    aegis.setSettings({ backup: { schedule: "daily", encrypt: false, lastRun: 1 } });
    await backupTick();
    expect(exportVaultMock).not.toHaveBeenCalled();
    expect(toastMock).toHaveBeenCalledTimes(1);
    const opts = toastMock.mock.calls[0][1] as {
      duration: number;
      action: { label: string; onClick: () => void };
    };
    expect(opts.duration).toBe(Infinity);
    expect(opts.action.label).toBe("Download");
    expect(aegis.getState().settings.backup.lastRun).toBeGreaterThan(1);

    opts.action.onClick();
    expect(exportVaultMock).toHaveBeenCalledTimes(1);

    await backupTick(); // not due again
    expect(toastMock).toHaveBeenCalledTimes(1);
  });
});
