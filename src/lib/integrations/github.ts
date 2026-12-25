import { createServerFn } from "@tanstack/react-start";
import type { ImportedWorkout } from "@/lib/grit/types";
import type { LyftaResult } from "./lyfta";

/**
 * GitHub's public events for a username (no key needed). Each push becomes one item, and at
 * most PER_DAY pushes a day count, so many tiny pushes can't farm XP. Only public activity is
 * visible, and GitHub keeps the last 90 days / 300 events.
 */
const MAX_PAGES = 3;
const PER_DAY = 5;
const USERNAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

type GhEvent = {
  id: string;
  type: string;
  created_at: string;
  repo?: { name?: string };
};

export const fetchGithubPushes = createServerFn({ method: "POST" })
  .inputValidator((d: { key: string; from?: string; limit?: number }) => {
    const key = typeof d?.key === "string" ? d.key.trim().replace(/^@/, "") : "";
    if (!USERNAME.test(key)) throw new Error("Invalid username");
    const from =
      typeof d.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.from) ? d.from : undefined;
    return { key, from, limit: d.limit === 1 ? 1 : 100 };
  })
  .handler(async ({ data }): Promise<LyftaResult> => {
    const pushes: GhEvent[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const url = `https://api.github.com/users/${encodeURIComponent(data.key)}/events/public?per_page=${data.limit}&page=${page}`;
      let res: Response;
      try {
        res = await fetch(url, {
          headers: {
            Accept: "application/vnd.github+json",
            "User-Agent": "grit-habits",
            "X-GitHub-Api-Version": "2022-11-28",
          },
        });
      } catch {
        return { ok: false, error: "unavailable" };
      }
      if (res.status === 404) return { ok: false, error: "bad-key" };
      if (res.status === 403 || res.status === 429) return { ok: false, error: "rate-limit" };
      if (!res.ok) return { ok: false, error: "unavailable" };
      const events = ((await res.json().catch(() => [])) as GhEvent[]) ?? [];
      for (const e of events) {
        if (e.type !== "PushEvent") continue;
        if (data.from && e.created_at.slice(0, 10) < data.from) continue;
        pushes.push(e);
      }
      // A connection check only needs to know the user exists.
      if (data.limit === 1 || events.length < data.limit) break;
    }
    // Count each day's first pushes (oldest first), so the same ones count on every sync.
    pushes.sort((a, b) => a.created_at.localeCompare(b.created_at));
    const perDay = new Map<string, number>();
    const items: ImportedWorkout[] = [];
    for (const e of pushes) {
      const day = e.created_at.slice(0, 10);
      const n = perDay.get(day) ?? 0;
      if (n >= PER_DAY) continue;
      perDay.set(day, n + 1);
      items.push({
        id: `gh-${e.id}`,
        title: `Push to ${e.repo?.name ?? "GitHub"}`.slice(0, 120),
        performedAt: e.created_at,
        sets: 1,
      });
    }
    return { ok: true, workouts: items };
  });
