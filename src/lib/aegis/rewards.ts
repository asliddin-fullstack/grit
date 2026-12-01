import type { CoinReward, Habit, Quest } from "./types";

/** Single source of truth for what a habit check pays (display AND payout). Amount 0 means 0. */
export function habitReward(h: Habit): CoinReward {
  return h.coinReward ?? { tier: "bronze", amount: 1 };
}

/** Single source of truth for what completing a quest pays (display AND payout). */
export function questReward(q: Quest): CoinReward {
  return q.coinReward ?? { tier: q.tier, amount: 1 };
}
