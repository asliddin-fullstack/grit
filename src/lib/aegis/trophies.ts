import { ATTRIBUTES, ATTR_META, type AegisState, type UnlockedTrophy } from "./types";
import { RANKS, attrLevel, rankForLevel, xpToLevel, totalXp } from "./leveling";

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

function build(): TrophyDef[] {
  const out: TrophyDef[] = [];

  for (const a of ATTRIBUTES) {
    for (const tier of ATTR_TIERS) {
      out.push({
        id: `attr-${a}-${tier}`,
        category: "attr",
        title: `${ATTR_META[a].full} ${tier}`,
        criterion: `Reach ${ATTR_META[a].label} level ${tier}`,
        check: (s) => attrLevel(s.hero, a).level >= tier,
      });
    }
  }

  for (const tier of LEVEL_TIERS) {
    out.push({
      id: `level-${tier}`,
      category: "level",
      title: `Hero Level ${tier}`,
      criterion: `Reach total level ${tier}`,
      check: (s) => xpToLevel(totalXp(s.hero)) >= tier,
    });
  }

  for (const r of RANKS) {
    out.push({
      id: `rank-${r.name.toLowerCase()}`,
      category: "rank",
      title: `Promoted: ${r.name}`,
      criterion: `Reach the rank of ${r.name}`,
      check: (s) =>
        rankForLevel(xpToLevel(totalXp(s.hero))).name === r.name ||
        xpToLevel(totalXp(s.hero)) > r.max,
    });
  }

  for (const tier of QUEST_TIERS) {
    out.push({
      id: `quests-${tier}`,
      category: "quests",
      title: `${tier} Quests Forged`,
      criterion: `Complete ${tier} quests`,
      check: (s) => s.quests.filter((q) => q.completedAt).length >= tier,
    });
  }

  out.push({
    id: "tome-first",
    category: "tome",
    title: "First Tome Finished",
    criterion: "Finish reading any book in the Library",
    check: (s) => s.library.some((b) => b.pagesRead >= b.totalPages && b.totalPages > 0),
  });
  out.push({
    id: "tome-five",
    category: "tome",
    title: "Five Tomes Read",
    criterion: "Finish 5 books",
    check: (s) =>
      s.library.filter((b) => b.pagesRead >= b.totalPages && b.totalPages > 0).length >= 5,
  });

  // ===== Habits =====
  for (const t of [7, 30, 100, 365]) {
    out.push({
      id: `habit-streak-${t}`,
      category: "habit",
      title: `${t}-Day Streak`,
      criterion: `Carry any habit ${t} days in a row`,
      check: (s) => s.habits.some((h) => h.streak >= t),
    });
  }
  for (const t of [50, 250, 1000]) {
    out.push({
      id: `habit-checks-${t}`,
      category: "habit",
      title: `${t} Habit Checks`,
      criterion: `Log ${t} total habit checks`,
      check: (s) => totalHabitChecks(s) >= t,
    });
  }
  out.push({
    id: "habit-perfect-week",
    category: "habit",
    title: "Perfect Week",
    criterion: "Check every habit 7 days running",
    check: (s) => {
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
    },
  });

  // ===== Coins =====
  out.push({
    id: "coin-bronze-100",
    category: "coin",
    title: "Hundred Bronze",
    criterion: "Hold 100 bronze coins",
    check: (s) => s.coins.bronze >= 100,
  });
  out.push({
    id: "coin-silver-50",
    category: "coin",
    title: "Fifty Silver",
    criterion: "Hold 50 silver coins",
    check: (s) => s.coins.silver >= 50,
  });
  out.push({
    id: "coin-gold-10",
    category: "coin",
    title: "Ten Gold",
    criterion: "Hold 10 gold coins",
    check: (s) => s.coins.gold >= 10,
  });
  out.push({
    id: "coin-first-purchase",
    category: "coin",
    title: "First Spend",
    criterion: "Buy your first shop reward",
    check: (s) => s.purchases.length >= 1,
  });
  out.push({
    id: "coin-ten-purchases",
    category: "coin",
    title: "Ten Spends",
    criterion: "Buy 10 shop rewards",
    check: (s) => s.purchases.length >= 10,
  });

  // ===== Training trophies removed =====

  // ===== Goals =====
  out.push({
    id: "goal-first",
    category: "goal",
    title: "Goal Achieved",
    criterion: "Complete any goal",
    check: (s) => s.goals.some((g) => g.current >= g.target && g.target > 0),
  });
  out.push({
    id: "goal-five",
    category: "goal",
    title: "Five Goals Completed",
    criterion: "Complete 5 goals",
    check: (s) => s.goals.filter((g) => g.current >= g.target && g.target > 0).length >= 5,
  });
  out.push({
    id: "goal-overachiever",
    category: "goal",
    title: "Overachiever",
    criterion: "Pass 2× target on any goal",
    check: (s) => s.goals.some((g) => g.target > 0 && g.current >= g.target * 2),
  });

  // ===== Review =====
  out.push({
    id: "review-first-weekly",
    category: "review",
    title: "First Weekly Review",
    criterion: "Have a full 7 days of activity",
    check: (s) =>
      Object.values(s.habitLogs).filter((d) => Object.keys(d).length > 0).length >= 7 ||
      s.dailySnapshots.length >= 7,
  });
  out.push({
    id: "review-first-monthly",
    category: "review",
    title: "First Monthly Snapshot",
    criterion: "Cross a month boundary with data",
    check: (s) => s.monthlySnapshots.length >= 1,
  });
  out.push({
    id: "review-twelve-weeks",
    category: "review",
    title: "Twelve Weeks Logged",
    criterion: "Accumulate 84 days of activity",
    check: (s) => s.dailySnapshots.length >= 84,
  });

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
