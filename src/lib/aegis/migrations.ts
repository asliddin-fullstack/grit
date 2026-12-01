// Schema migration pipeline for AegisState.
import { DEFAULT_SETTINGS, type AegisState } from "./types";

export const CURRENT_VERSION = 2;

export interface MigrationResult {
  state: AegisState;
  fromVersion: number;
  toVersion: number;
  repairs: string[];
}

// Legacy vaults are untyped by nature; migrations probe arbitrary historical shapes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

function asArray<T>(v: unknown, label: string, repairs: string[]): T[] {
  if (Array.isArray(v)) return v as T[];
  if (v != null) repairs.push(`${label}: expected array, replaced with []`);
  return [];
}

function migrateV1toV2(s: AnyObj, repairs: string[]): AnyObj {
  if (!s.settings) {
    s.settings = { ...DEFAULT_SETTINGS };
    repairs.push("settings: added defaults (v2)");
  }
  if (!Array.isArray(s.dailySnapshots)) {
    s.dailySnapshots = [];
    repairs.push("dailySnapshots: initialized (v2)");
  }
  return s;
}

export function migrate(rawState: unknown, fromVersion: number): MigrationResult {
  const repairs: string[] = [];
  let s: AnyObj = (
    rawState && typeof rawState === "object" ? { ...(rawState as AnyObj) } : {}
  ) as AnyObj;

  // Ensure baseline shape (any missing arrays/objects)
  s.hero =
    s.hero && typeof s.hero === "object"
      ? s.hero
      : { name: "Hero", xp: { str: 0, agi: 0, int: 0, vit: 0, cha: 0 } };
  s.hero.xp =
    s.hero.xp && typeof s.hero.xp === "object"
      ? s.hero.xp
      : { str: 0, agi: 0, int: 0, vit: 0, cha: 0 };
  for (const k of ["str", "agi", "int", "vit", "cha"] as const) {
    if (typeof s.hero.xp[k] !== "number" || !isFinite(s.hero.xp[k])) {
      s.hero.xp[k] = 0;
      repairs.push(`hero.xp.${k}: defaulted to 0`);
    }
  }
  s.coins = s.coins && typeof s.coins === "object" ? s.coins : { gold: 0, silver: 0, bronze: 0 };
  for (const t of ["gold", "silver", "bronze"] as const) {
    if (typeof s.coins[t] !== "number") {
      s.coins[t] = 0;
      repairs.push(`coins.${t}: defaulted to 0`);
    }
  }
  s.quests = asArray(s.quests, "quests", repairs);
  s.goals = asArray(s.goals, "goals", repairs);
  s.shop = asArray(s.shop, "shop", repairs);
  s.library = asArray(s.library, "library", repairs);
  s.habits = asArray(s.habits, "habits", repairs);
  delete s.journal;
  delete s.nutrition;
  if (s.settings && typeof s.settings === "object") {
    delete s.settings.nutritionTargets;
    delete s.settings.nutritionAverageOverrides;
  }
  s.training = asArray(s.training, "training", repairs);
  s.trophies = asArray(s.trophies, "trophies", repairs);
  s.purchases = asArray(s.purchases, "purchases", repairs);
  if (!s.habitLogs || typeof s.habitLogs !== "object") {
    s.habitLogs = {};
    repairs.push("habitLogs: initialized");
  }
  s.timer = s.timer ?? null;
  if (!Array.isArray(s.monthlySnapshots)) s.monthlySnapshots = [];
  if (!Array.isArray(s.weeklySnapshots)) s.weeklySnapshots = [];
  if (!Array.isArray(s.yearlySnapshots)) s.yearlySnapshots = [];

  // Backfill createdAt for habits/goals so UI never shows blanks.
  const now = Date.now();
  s.habits = (s.habits as AnyObj[]).map((h) =>
    h && typeof h === "object" && typeof h.createdAt !== "number" ? { ...h, createdAt: now } : h,
  );
  s.goals = (s.goals as AnyObj[]).map((g) =>
    g && typeof g === "object" && typeof g.createdAt !== "number" ? { ...g, createdAt: now } : g,
  );

  let v = Math.max(1, Math.floor(fromVersion || 1));
  if (v < 2) {
    s = migrateV1toV2(s, repairs);
    v = 2;
  }
  // Future migrations slot in here.

  return { state: s as AegisState, fromVersion: fromVersion || 1, toVersion: v, repairs };
}
