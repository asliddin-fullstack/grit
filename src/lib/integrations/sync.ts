import { toast } from "sonner";
import { grit } from "@/lib/grit/store";
import type { IntegrationId } from "@/lib/grit/types";
import { tNow } from "@/lib/i18n";
import { fetchLyftaWorkouts, type LyftaResult } from "./lyfta";

const EVERY_MS = 5 * 60_000;
let running: Promise<LyftaResult | null> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

/** Pull new workouts from every connected app and reward them. Safe to call often. */
export function syncIntegrations(opts: { announce?: boolean } = {}): Promise<LyftaResult | null> {
  if (running) return running;
  const link = grit.getState().settings.integrations?.lyfta;
  if (!link) return Promise.resolve(null);
  // Background syncs at most once a minute (tab switching can fire often).
  if (!opts.announce && link.lastSyncAt && Date.now() - link.lastSyncAt < 60_000) {
    return Promise.resolve(null);
  }
  running = fetchLyftaWorkouts({ data: { key: link.key, from: link.since } })
    .then((res) => {
      if (res.ok) {
        const { count, xp } = grit.importWorkouts("lyfta", res.workouts);
        if (count > 0) toast.success(tNow("apps.imported", { n: count, xp }));
        else if (opts.announce) toast(tNow("apps.upToDate"));
      } else if (opts.announce || res.error === "bad-key") {
        toast.error(tNow(`apps.err.${res.error}`));
      }
      return res;
    })
    .catch(() => {
      if (opts.announce) toast.error(tNow("apps.err.unavailable"));
      return null;
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/** Sync now, every 5 minutes while the app is open, and whenever it comes back into view or online. */
export function startIntegrationSync() {
  if (timer || typeof window === "undefined") return;
  void syncIntegrations();
  timer = setInterval(() => void syncIntegrations(), EVERY_MS);
  const wake = () => {
    if (document.visibilityState === "visible") void syncIntegrations();
  };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("focus", wake);
  window.addEventListener("online", wake);
}

/** Check a key against the app before saving it. */
export async function testKey(provider: IntegrationId, key: string): Promise<LyftaResult> {
  void provider;
  try {
    return await fetchLyftaWorkouts({ data: { key, limit: 1 } });
  } catch {
    return { ok: false, error: "unavailable" };
  }
}
