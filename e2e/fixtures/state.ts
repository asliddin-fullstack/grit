// Builders for remote hero states. The browser runs with timezoneId "UTC" (playwright.config),
// so date keys here are computed with UTC getters to match the app's local-time keys.

export type Json = Record<string, unknown>;
type Attr = "str" | "agi" | "int" | "vit" | "cha";
type Tier = "gold" | "silver" | "bronze";

const pad = (n: number) => String(n).padStart(2, "0");

export function dayKey(d: Date = new Date()): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function daysAgo(n: number): string {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - n);
  return dayKey(d);
}

/** Monday of the last fully completed Mon–Sun week (mirrors scheduler.previousWeekStart). */
function previousWeekStart(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12));
  d.setUTCDate(d.getUTCDate() - 7);
  const diff = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - diff);
  return dayKey(d);
}

function previousMonthKey(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 12));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

let seq = 0;
export const uid = (prefix: string) => `${prefix}${++seq}${Math.random().toString(36).slice(2, 6)}`;

export function habit(name: string, extra: Json = {}): Json {
  return {
    id: uid("h"),
    name,
    attribute: "vit" as Attr,
    xpPerCheck: 5,
    streak: 0,
    coinReward: { tier: "bronze" as Tier, amount: 1 },
    tags: [],
    createdAt: Date.now() - 30 * 86400000,
    ...extra,
  };
}

export function quest(title: string, extra: Json = {}): Json {
  return {
    id: uid("q"),
    title,
    attribute: "int" as Attr,
    tier: "bronze" as Tier,
    minutes: 30,
    createdAt: Date.now() - 86400000,
    tags: [],
    coinReward: { tier: "bronze" as Tier, amount: 3 },
    ...extra,
  };
}

export function book(title: string, extra: Json = {}): Json {
  return {
    id: uid("b"),
    title,
    totalPages: 20,
    pagesRead: 0,
    pagesRewarded: 0,
    finishRewarded: false,
    attribute: "int" as Attr,
    ...extra,
  };
}

export function shopItem(name: string, costTier: Tier, costAmount: number, extra: Json = {}): Json {
  return { id: uid("s"), name, costTier, costAmount, ...extra };
}

/**
 * A "quiet" hero: today's rollover done, last week/month snapshots present and every trophy
 * this state already qualifies for recorded, so loading it causes no automatic save or toast.
 */
export function baseState(overrides: Json = {}): Json {
  const now = Date.now();
  const week = previousWeekStart();
  const month = previousMonthKey();
  const snap = {
    totalXp: 0,
    questsCompleted: 0,
    habitCheckRate: 0,
    moodAvg: null,
    trophiesEarned: 0,
  };
  const base: Json = {
    hero: { name: "Tester", xp: { str: 0, agi: 0, int: 0, vit: 0, cha: 0 } },
    coins: { gold: 0, silver: 0, bronze: 0 },
    quests: [],
    goals: [],
    shop: [],
    timer: null,
    library: [],
    habits: [],
    habitLogs: {},
    habitAwards: {},
    levelRewardedUpTo: 1,
    dailyNotes: [],
    training: [],
    trophies: [
      { id: "rank-herald", at: now },
      { id: "review-first-monthly", at: now },
    ],
    purchases: [],
    settings: {
      theme: "stone",
      font: "cinzel",
      sound: false,
      haptics: false,
      // A returning player: the beginner tour is covered by its own tests.
      tourSeen: true,
    },
    dailySnapshots: [],
    monthlySnapshots: [{ month, ...snap }],
    weeklySnapshots: [{ weekStart: week, ...snap, savedAt: now }],
    yearlySnapshots: [],
    lastRolloverDate: dayKey(),
    lastWeeklySnapshotDate: dayKey(),
    lastMonthlySnapshotKey: month,
  };
  return { ...base, ...overrides };
}
