import { toast } from "sonner";
import { grit } from "@/lib/grit/store";
import { INTEGRATIONS, type IntegrationId } from "@/lib/grit/types";
import { tNow, type MessageKey } from "@/lib/i18n";
import { fetchLyftaWorkouts, type LyftaResult } from "./lyfta";
import { fetchGithubPushes } from "./github";

const EVERY_MS = 5 * 60_000;
const FETCH: Record<IntegrationId, typeof fetchLyftaWorkouts> = {
  lyfta: fetchLyftaWorkouts,
  github: fetchGithubPushes,
};
/** Lyfta's strings predate other apps and keep their keys; the rest use `apps.<id>.*`. */
const msg = (provider: IntegrationId, key: string) =>
  (provider === "lyfta" ? `apps.${key}` : `apps.${provider}.${key}`) as MessageKey;
const running: Partial<Record<IntegrationId, Promise<LyftaResult | null>>> = {};
let timer: ReturnType<typeof setInterval> | null = null;

function syncOne(provider: IntegrationId, announce: boolean): Promise<LyftaResult | null> {
  const busy = running[provider];
  if (busy) return busy;
  const link = grit.getState().settings.integrations?.[provider];
  if (!link) return Promise.resolve(null);
  // Background syncs at most once a minute (tab switching can fire often).
  if (!announce && link.lastSyncAt && Date.now() - link.lastSyncAt < 60_000) {
    return Promise.resolve(null);
  }
  const name = tNow(`apps.${provider}` as MessageKey);
  const p = FETCH[provider]({ data: { key: link.key, from: link.since } })
    .then((res) => {
      if (res.ok) {
        const { count, xp } = grit.importWorkouts(provider, res.workouts);
        if (count > 0) toast.success(tNow(msg(provider, "imported"), { n: count, xp }));
        else if (announce) toast(tNow("apps.upToDateAny", { app: name }));
      } else if (announce || res.error === "bad-key") {
        toast.error(tNow(msg(provider, `err.${res.error}`)));
      }
      return res;
    })
    .catch(() => {
      if (announce) toast.error(tNow(msg(provider, "err.unavailable")));
      return null;
    })
    .finally(() => {
      delete running[provider];
    });
  running[provider] = p;
  return p;
}

/** Pull new items from every connected app (or just one) and reward them. Safe to call often. */
export async function syncIntegrations(
  opts: { announce?: boolean; only?: IntegrationId } = {},
): Promise<void> {
  const list = opts.only ? [opts.only] : INTEGRATIONS;
  await Promise.all(list.map((p) => syncOne(p, !!opts.announce)));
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

/** Check a key (or username) against the app before saving it. */
export async function testKey(provider: IntegrationId, key: string): Promise<LyftaResult> {
  try {
    return await FETCH[provider]({ data: { key, limit: 1 } });
  } catch {
    return { ok: false, error: "bad-key" };
  }
}
