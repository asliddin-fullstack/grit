import { createServerFn } from "@tanstack/react-start";
import type { ImportedWorkout } from "@/lib/grit/types";

/**
 * Lyfta's personal API (https://my.lyfta.app/community/api). The browser can't call it
 * directly, so this server function forwards the user's own key to the fixed Lyfta host and
 * returns only what Grit needs. Nothing is stored on the server.
 */
const BASE = "https://my.lyfta.app/api/v1/workouts";
const MAX_PAGES = 5;

export type LyftaResult =
  | { ok: true; workouts: ImportedWorkout[] }
  | { ok: false; error: "bad-key" | "rate-limit" | "unavailable" };

type LyftaSet = { is_completed?: boolean };
type LyftaWorkout = {
  id: number | string;
  title?: string;
  workout_perform_date?: string;
  exercises?: { sets?: LyftaSet[] }[];
};
type LyftaPage = { workouts?: LyftaWorkout[]; total_pages?: number };

export const fetchLyftaWorkouts = createServerFn({ method: "POST" })
  .inputValidator((d: { key: string; from?: string; limit?: number }) => {
    const key = typeof d?.key === "string" ? d.key.trim() : "";
    if (!key || key.length > 500 || /\s/.test(key)) throw new Error("Invalid key");
    const from =
      typeof d.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.from) ? d.from : undefined;
    const limit = Math.min(100, Math.max(1, Math.floor(Number(d.limit) || 100)));
    return { key, from, limit };
  })
  .handler(async ({ data }): Promise<LyftaResult> => {
    const workouts: ImportedWorkout[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const url = new URL(BASE);
      url.searchParams.set("limit", String(data.limit));
      url.searchParams.set("page", String(page));
      if (data.from) url.searchParams.set("from", data.from);
      let res: Response;
      try {
        res = await fetch(url, {
          headers: { Authorization: `Bearer ${data.key}`, Accept: "application/json" },
        });
      } catch {
        return { ok: false, error: "unavailable" };
      }
      if (res.status === 401 || res.status === 403) return { ok: false, error: "bad-key" };
      if (res.status === 429) return { ok: false, error: "rate-limit" };
      if (!res.ok) return { ok: false, error: "unavailable" };
      const body = (await res.json().catch(() => ({}))) as LyftaPage;
      for (const w of body.workouts ?? []) {
        workouts.push({
          id: String(w.id),
          title: (w.title || "Workout").slice(0, 120),
          performedAt: w.workout_perform_date ?? "",
          sets: (w.exercises ?? []).reduce(
            (n, ex) => n + (ex.sets ?? []).filter((s) => s.is_completed !== false).length,
            0,
          ),
        });
      }
      if (data.limit < 100 || page >= (body.total_pages ?? 1)) break;
    }
    return { ok: true, workouts };
  });
