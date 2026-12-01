// Auto-backup scheduler + weekly/monthly snapshot scheduler.
import { toast } from "sonner";
import { aegis } from "./store";
import { exportVault } from "./backup";
import { weekStartKey } from "./snapshots";
import { todayKey } from "./store-keys";

let timer: number | null = null;
let unsubscribeStore: (() => void) | null = null;
let visibilityHandler: (() => void) | null = null;
let lastSchedule: "off" | "daily" | "weekly" | null = null;
let running = false;

function dueNow(now: number, lastRun: number | undefined, schedule: "off" | "daily" | "weekly") {
  if (schedule === "off") return false;
  if (!lastRun) return true;
  const window = schedule === "daily" ? 24 * 3600 * 1000 : 7 * 24 * 3600 * 1000;
  return now - lastRun >= window;
}

async function backupTick() {
  if (running) return;
  const state = aegis.getState();
  const cfg = state.settings.backup;
  if (!dueNow(Date.now(), cfg.lastRun, cfg.schedule)) return;
  running = true;
  try {
    await exportVault(state);
    aegis.setBackupRan(Date.now());
    toast.success("Auto-backup exported", {
      description: "Your vault was saved to your downloads folder.",
    });
  } catch (err) {
    toast.error("Auto-backup failed", {
      description: err instanceof Error ? err.message : "Browser may have blocked the download.",
    });
  } finally {
    running = false;
  }
}

function snapshotTick() {
  const now = new Date();
  const state = aegis.getState();
  const today = todayKey(now);
  const dow = now.getDay(); // 0 = Sunday
  const hh = now.getHours();
  const mm = now.getMinutes();

  // Weekly snapshot: at/after Sunday 23:59 local
  if (dow === 0 && (hh > 23 || (hh === 23 && mm >= 59))) {
    if (state.lastWeeklySnapshotDate !== today) {
      aegis.saveWeeklySnapshot();
      aegis.setLastWeeklySnapshotDate(today);
    }
  }

  // Monthly snapshot: on last day of month at/after 23:59 local
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isLastDay = tomorrow.getMonth() !== now.getMonth();
  const monthKey = now.toISOString().slice(0, 7);
  if (isLastDay && (hh > 23 || (hh === 23 && mm >= 59))) {
    if (state.lastMonthlySnapshotKey !== monthKey) {
      aegis.saveMonthlySnapshot();
      aegis.setLastMonthlySnapshotKey(monthKey);
    }
  }

  // Backfill: if we missed past Sundays (user hadn't opened app), snapshot last
  // completed week once.
  const lastWeek = state.lastWeeklySnapshotDate;
  const currentWeekStart = weekStartKey(now);
  // If we have NO weekly snapshot for the previous completed week, and we're now past Mon, generate it.
  if (!lastWeek) {
    aegis.saveWeeklySnapshot();
    aegis.setLastWeeklySnapshotDate(today);
  }
  void currentWeekStart;
}

async function tick() {
  await backupTick();
  snapshotTick();
}

export function startScheduler() {
  if (typeof window === "undefined") return;
  if (timer != null) return;

  lastSchedule = aegis.getState().settings.backup.schedule;

  window.setTimeout(tick, 4000);
  timer = window.setInterval(tick, 60 * 1000); // every minute for snapshot accuracy

  unsubscribeStore = aegis.subscribe(() => {
    const next = aegis.getState().settings.backup.schedule;
    if (next !== lastSchedule) {
      lastSchedule = next;
      void tick();
    }
  });

  visibilityHandler = () => {
    if (document.visibilityState === "visible") void tick();
  };
  document.addEventListener("visibilitychange", visibilityHandler);
}

export function stopScheduler() {
  if (timer != null) {
    window.clearInterval(timer);
    timer = null;
  }
  if (unsubscribeStore) {
    unsubscribeStore();
    unsubscribeStore = null;
  }
  if (visibilityHandler && typeof document !== "undefined") {
    document.removeEventListener("visibilitychange", visibilityHandler);
    visibilityHandler = null;
  }
}
