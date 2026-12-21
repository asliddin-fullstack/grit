import { ATTRIBUTES, ATTR_META, type AegisState, type UnlockedTrophy } from "./types";
import { RANKS, attrLevel, rankForLevel, xpToLevel, totalXp } from "./leveling";
import { tNow, type MessageKey, type Vars } from "@/lib/i18n";

export type TrophyCategory =
  "attr" | "level" | "rank" | "quests" | "tome" | "habit" | "coin" | "goal" | "review";

export interface TrophyDef {
  id: string;
  category: TrophyCategory;
  title: string;
  criterion: string;
  check: (s: AegisState) => boolean;
}

const ATTR_TIERS = [10, 25, 50, 75, 100];
const LEVEL_TIERS = [10, 25, 50, 75, 100];
const QUEST_TIERS = [10, 50, 100, 500];

function totalHabitChecks(s: AegisState) {
  let n = 0;
  for (const day of Object.values(s.habitLogs)) n += Object.keys(day).length;
  return n;
}

/** Title and criterion are read in the current UI language each time they are shown. */
function words(key: string, vars: () => Vars = () => ({})) {
  return {
    get title() {
      return tNow(`trophy.${key}.title` as MessageKey, vars());
    },
    get criterion() {
      return tNow(`trophy.${key}.crit` as MessageKey, vars());
    },
  };
}

function trophy(
  id: string,
  category: TrophyCategory,
  text: ReturnType<typeof words>,
  check: (s: AegisState) => boolean,
): TrophyDef {
  return Object.defineProperties({ id, category, check } as TrophyDef, {
    title: { get: () => text.title, enumerable: true },
    criterion: { get: () => text.criterion, enumerable: true },
  });
}

function build(): TrophyDef[] {
  const out: TrophyDef[] = [];

  for (const a of ATTRIBUTES) {
    for (const tier of ATTR_TIERS) {
      out.push(
        trophy(
          `attr-${a}-${tier}`,
          "attr",
          words("attr", () => ({ attr: ATTR_META[a].full, short: ATTR_META[a].label, n: tier })),
          (s) => attrLevel(s.hero, a).level >= tier,
        ),
      );
    }
  }

  for (const tier of LEVEL_TIERS) {
    out.push(
      trophy(
        `level-${tier}`,
        "level",
        words("level", () => ({ n: tier })),
        (s) => xpToLevel(totalXp(s.hero)) >= tier,
      ),
    );
  }

  for (const r of RANKS) {
    out.push(
      trophy(
        `rank-${r.key}`,
        "rank",
        words("rank", () => ({ rank: r.name })),
        (s) =>
          rankForLevel(xpToLevel(totalXp(s.hero))).key === r.key ||
          xpToLevel(totalXp(s.hero)) > r.max,
      ),
    );
  }

  for (const tier of QUEST_TIERS) {
    out.push(
      trophy(
        `quests-${tier}`,
        "quests",
        words("quests", () => ({ n: tier })),
        (s) => s.quests.filter((q) => q.completedAt).length >= tier,
      ),
    );
  }

  out.push(
    trophy("tome-first", "tome", words("tomeFirst"), (s) =>
      s.library.some((b) => b.pagesRead >= b.totalPages && b.totalPages > 0),
    ),
  );
  out.push(
    trophy(
      "tome-five",
      "tome",
      words("tomeFive"),
      (s) => s.library.filter((b) => b.pagesRead >= b.totalPages && b.totalPages > 0).length >= 5,
    ),
  );

  // ===== Habits =====
  for (const t of [7, 30, 100, 365]) {
    out.push(
      trophy(
        `habit-streak-${t}`,
        "habit",
        words("streak", () => ({ n: t })),
        (s) => s.habits.some((h) => h.streak >= t),
      ),
    );
  }
  for (const t of [50, 250, 1000]) {
    out.push(
      trophy(
        `habit-checks-${t}`,
        "habit",
        words("checks", () => ({ n: t })),
        (s) => totalHabitChecks(s) >= t,
      ),
    );
  }
  out.push(
    trophy("habit-perfect-week", "habit", words("perfectWeek"), (s) => {
      if (s.habits.length === 0) return false;
      const complete = (d: string) => s.habits.every((h) => s.habitLogs[d]?.[h.id]);
      // Any run of 7 consecutive calendar days on which every habit was checked.
      for (const start of Object.keys(s.habitLogs)) {
        const cursor = new Date(start + "T12:00:00");
        let ok = true;
        for (let i = 0; i < 7 && ok; i++) {
          const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
          if (!complete(key)) ok = false;
          cursor.setDate(cursor.getDate() + 1);
        }
        if (ok) return true;
      }
      return false;
    }),
  );

  // ===== Coins =====
  out.push(trophy("coin-bronze-100", "coin", words("bronze100"), (s) => s.coins.bronze >= 100));
  out.push(trophy("coin-silver-50", "coin", words("silver50"), (s) => s.coins.silver >= 50));
  out.push(trophy("coin-gold-10", "coin", words("gold10"), (s) => s.coins.gold >= 10));
  out.push(
    trophy("coin-first-purchase", "coin", words("firstSpend"), (s) => s.purchases.length >= 1),
  );
  out.push(
    trophy("coin-ten-purchases", "coin", words("tenSpends"), (s) => s.purchases.length >= 10),
  );

  // ===== Training trophies removed =====

  // ===== Goals =====
  out.push(
    trophy("goal-first", "goal", words("goalFirst"), (s) =>
      s.goals.some((g) => g.current >= g.target && g.target > 0),
    ),
  );
  out.push(
    trophy(
      "goal-five",
      "goal",
      words("goalFive"),
      (s) => s.goals.filter((g) => g.current >= g.target && g.target > 0).length >= 5,
    ),
  );
  out.push(
    trophy("goal-overachiever", "goal", words("overachiever"), (s) =>
      s.goals.some((g) => g.target > 0 && g.current >= g.target * 2),
    ),
  );

  // ===== Review =====
  out.push(
    trophy(
      "review-first-weekly",
      "review",
      words("weekly"),
      (s) =>
        Object.values(s.habitLogs).filter((d) => Object.keys(d).length > 0).length >= 7 ||
        s.dailySnapshots.length >= 7,
    ),
  );
  out.push(
    trophy(
      "review-first-monthly",
      "review",
      words("monthly"),
      (s) => s.monthlySnapshots.length >= 1,
    ),
  );
  out.push(
    trophy(
      "review-twelve-weeks",
      "review",
      words("twelveWeeks"),
      (s) => s.dailySnapshots.length >= 84,
    ),
  );

  return out;
}

export const TROPHIES: TrophyDef[] = build();
export const TROPHY_INDEX = new Map(TROPHIES.map((t) => [t.id, t]));

export function detectNewlyUnlocked(next: AegisState): UnlockedTrophy[] {
  const owned = new Set(next.trophies.map((t) => t.id));
  const now = Date.now();
  const added: UnlockedTrophy[] = [];
  for (const def of TROPHIES) {
    if (owned.has(def.id)) continue;
    try {
      if (def.check(next)) added.push({ id: def.id, at: now });
    } catch {
      /* ignore */
    }
  }
  return added;
}
