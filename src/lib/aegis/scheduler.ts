// Weekly/monthly snapshot scheduler.
import { aegis } from "./store";
import { weekStartKey } from "./snapshots";
import { monthKey, todayKey } from "./store-keys";

let timer: number | null = null;
let visibilityHandler: (() => void) | null = null;

/** Monday (local) of the last fully completed Mon–Sun week before the week containing `now`. */
export function previousWeekStart(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  d.setDate(d.getDate() - 7);
  return weekStartKey(d);
}

/** Local "YYYY-MM" of the last fully completed month. */
export function previousMonthKey(now: Date = new Date()): string {
  return monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1, 12));
}

/**
 * On any tick, make sure the most recent completed week and month have a snapshot. This
 * back-fills periods that ended while the app was closed instead of only firing at 23:59.
 */
export function snapshotTick(now: Date = new Date()) {
  const week = previousWeekStart(now);
  if (!aegis.getState().weeklySnapshots.some((w) => w.weekStart === week)) {
    aegis.saveWeeklySnapshot(week);
    aegis.setLastWeeklySnapshotDate(todayKey(now));
  }
  const month = previousMonthKey(now);
  if (!aegis.getState().monthlySnapshots.some((m) => m.month === month)) {
    aegis.saveMonthlySnapshot(month);
    aegis.setLastMonthlySnapshotKey(month);
  }
}

function tick() {
  snapshotTick();
}

export function startScheduler() {
  if (typeof window === "undefined") return;
  if (timer != null) return;

  window.setTimeout(tick, 4000);
  timer = window.setInterval(tick, 60 * 1000); // every minute for snapshot accuracy

  visibilityHandler = () => {
    if (document.visibilityState === "visible") tick();
  };
  document.addEventListener("visibilitychange", visibilityHandler);
}

export function stopScheduler() {
  if (timer != null) {
    window.clearInterval(timer);
    timer = null;
  }
  if (visibilityHandler && typeof document !== "undefined") {
    document.removeEventListener("visibilitychange", visibilityHandler);
    visibilityHandler = null;
  }
}
