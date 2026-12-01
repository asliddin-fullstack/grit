// Auto-backup reminder + weekly/monthly snapshot scheduler.
import { toast } from "sonner";
import { aegis } from "./store";
import { exportVault } from "./backup";
import { weekStartKey } from "./snapshots";
import { monthKey, todayKey } from "./store-keys";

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

/**
 * Auto-backup is a reminder, not a forced download (browsers block unprompted downloads).
 * The toast stays until dismissed; lastRun is marked when it is shown.
 */
export async function backupTick(now: number = Date.now()) {
  if (running) return;
  const cfg = aegis.getState().settings.backup;
  if (!dueNow(now, cfg.lastRun, cfg.schedule)) return;
  running = true;
  try {
    aegis.setBackupRan(now);
    toast("Time to back up your vault", {
      description: "Download a copy of your hero to keep somewhere safe.",
      duration: Infinity,
      action: {
        label: "Download",
        onClick: () => {
          exportVault(aegis.getState()).catch((err: unknown) => {
            toast.error("Backup download failed", {
              description:
                err instanceof Error ? err.message : "Browser may have blocked the download.",
            });
          });
        },
      },
    });
  } finally {
    running = false;
  }
}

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
