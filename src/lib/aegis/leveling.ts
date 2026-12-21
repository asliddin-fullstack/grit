import { tNow, type MessageKey } from "@/lib/i18n";
import type { Attribute, Hero } from "./types";
import heraldMedal from "@/assets/ranks/herald.png";
import guardianMedal from "@/assets/ranks/guardian.png";
import crusaderMedal from "@/assets/ranks/crusader.png";
import archonMedal from "@/assets/ranks/archon.png";
import legendMedal from "@/assets/ranks/legend.png";
import ancientMedal from "@/assets/ranks/ancient.png";
import divineMedal from "@/assets/ranks/divine.png";
import immortalMedal from "@/assets/ranks/immortal.png";

export const MAX_LEVEL = 100;
export const LEVEL_100_TOTAL_XP = 985_500;
export const BASE_LEVEL_XP = 180;
export const LEVEL_GROWTH_RATE = 1.0603769356852064;

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  if (level >= MAX_LEVEL) return LEVEL_100_TOTAL_XP;
  return Math.round(
    (BASE_LEVEL_XP * (Math.pow(LEVEL_GROWTH_RATE, level - 1) - 1)) / (LEVEL_GROWTH_RATE - 1),
  );
}

export function xpForNextLevel(level: number): number {
  if (level >= MAX_LEVEL) return 0;
  const current = Math.max(1, Math.floor(level));
  return xpForLevel(current + 1) - xpForLevel(current);
}

export function xpToLevel(xp: number): number {
  if (xp >= LEVEL_100_TOTAL_XP) return MAX_LEVEL;
  const safeXp = Math.max(0, xp);
  for (let level = 1; level < MAX_LEVEL; level++) {
    if (safeXp < xpForLevel(level + 1)) return level;
  }
  return MAX_LEVEL;
}

export function levelProgress(xp: number) {
  const level = xpToLevel(xp);
  if (level >= MAX_LEVEL) {
    const previous = xpForLevel(MAX_LEVEL - 1);
    const need = xpForLevel(MAX_LEVEL) - previous;
    return { level, into: need, need, pct: 100 };
  }
  const current = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const need = next - current;
  const into = Math.max(0, Math.min(need, xp - current));
  return { level, into, need, pct: Math.min(100, (into / need) * 100) };
}

export function totalXp(hero: Hero): number {
  return hero.xp.str + hero.xp.agi + hero.xp.int + hero.xp.vit + hero.xp.cha;
}

export function attrLevel(hero: Hero, attr: Attribute) {
  return levelProgress(hero.xp[attr]);
}

export interface Rank {
  /** Stable id used in saved trophy ids (`rank-<key>`); never change it. */
  key: string;
  name: string;
  min: number;
  max: number;
  medal: string;
}

/** `name` is read in the current UI language (English: Rookie … Legend). */
function rank(key: string, min: number, max: number, medal: string): Rank {
  return {
    key,
    min,
    max,
    medal,
    get name() {
      return tNow(`rank.${key}` as MessageKey);
    },
  };
}

export const RANKS: Rank[] = [
  rank("herald", 1, 10, heraldMedal),
  rank("guardian", 11, 20, guardianMedal),
  rank("crusader", 21, 30, crusaderMedal),
  rank("archon", 31, 40, archonMedal),
  rank("legend", 41, 50, legendMedal),
  rank("ancient", 51, 60, ancientMedal),
  rank("divine", 61, 70, divineMedal),
  rank("immortal", 71, 100, immortalMedal),
];

export function rankForLevel(level: number): Rank {
  const top = RANKS[RANKS.length - 1];
  if (level > top.max) return top;
  return RANKS.find((r) => level >= r.min && level <= r.max) ?? RANKS[0];
}

export function rankTier(level: number): number {
  // 1..5 star within a rank (purely cosmetic)
  const r = rankForLevel(level);
  const span = r.max - r.min;
  if (span <= 0) return 5;
  const into = level - r.min;
  return Math.min(5, Math.max(1, Math.ceil(((into + 1) / (span + 1)) * 5)));
}
