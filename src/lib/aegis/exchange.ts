import type { CoinReward, CoinTier } from "./types";

/**
 * Auto-calculated coin reward: 1 bronze coin per 10 XP.
 * E.g. 10 XP → 1 bronze, 25 XP → 2 bronze, 90 XP → 9 bronze.
 */
export function autoCoinReward(xp: number): CoinReward {
  return { tier: "bronze", amount: Math.max(0, Math.floor(xp / 10)) };
}

// Medieval £sd-style:
// 12 bronze (pence) = 1 silver (shilling)
// 20 silver = 1 gold (pound)
export const BRONZE_PER_SILVER = 12;
export const SILVER_PER_GOLD = 20;
export const BRONZE_PER_GOLD = BRONZE_PER_SILVER * SILVER_PER_GOLD; // 240

// Rank coins: how many bronze a coin is worth (the universal base unit).
export const COIN_BRONZE: Record<CoinTier, number> = {
  bronze: 1,
  silver: BRONZE_PER_SILVER,
  gold: BRONZE_PER_GOLD,
};

/** Auto-suggest a coin tier based on duration of effort (minutes). */
export function suggestTier(minutes: number): CoinTier {
  if (minutes >= 60) return "gold";
  if (minutes >= 30) return "silver";
  return "bronze";
}

export interface ExchangeResult {
  ok: boolean;
  reason?: string;
  spent?: number;
  gained?: number;
}

/** Convert `amount` of `from` into `to`. Returns the new coin balances or an error. */
export function exchange(
  coins: Record<CoinTier, number>,
  from: CoinTier,
  to: CoinTier,
  amount: number,
): { ok: true; coins: Record<CoinTier, number>; gained: number } | { ok: false; reason: string } {
  if (from === to) return { ok: false, reason: "Same coin type" };
  if (amount <= 0) return { ok: false, reason: "Amount must be positive" };
  if (coins[from] < amount) return { ok: false, reason: `Not enough ${from}` };

  const totalBronze = amount * COIN_BRONZE[from];
  const gained = Math.floor(totalBronze / COIN_BRONZE[to]);
  if (gained <= 0) {
    return {
      ok: false,
      reason: `Need at least ${Math.ceil(COIN_BRONZE[to] / COIN_BRONZE[from])} ${from}`,
    };
  }
  // Leftover bronze cannot be returned (lossy upward exchange) — but for
  // downward exchange (gold→silver) the math is always exact.
  const leftoverBronze = totalBronze - gained * COIN_BRONZE[to];
  const next = { ...coins, [from]: coins[from] - amount, [to]: coins[to] + gained };
  // Refund any leftover as bronze (only relevant when to !== bronze).
  if (leftoverBronze > 0 && to !== "bronze") {
    next.bronze = next.bronze + leftoverBronze;
  }
  return { ok: true, coins: next, gained };
}
