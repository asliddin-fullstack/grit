import { tNow, type MessageKey } from "@/lib/i18n";

export type Attribute = "str" | "agi" | "int" | "vit" | "cha";
export type CoinTier = "gold" | "silver" | "bronze";

export const ATTRIBUTES: Attribute[] = ["str", "agi", "int", "vit", "cha"];

interface AttrMeta {
  label: string;
  full: string;
  tagline: string;
  color: string;
}

/** Text fields are read in the current UI language (English: STR / Strength / Body & Power). */
function attrMeta(a: Attribute): AttrMeta {
  return {
    color: `var(--${a})`,
    get label() {
      return tNow(`attr.${a}.short` as MessageKey);
    },
    get full() {
      return tNow(`attr.${a}.full` as MessageKey);
    },
    get tagline() {
      return tNow(`attr.${a}.tagline` as MessageKey);
    },
  };
}

export const ATTR_META: Record<Attribute, AttrMeta> = {
  str: attrMeta("str"),
  agi: attrMeta("agi"),
  int: attrMeta("int"),
  vit: attrMeta("vit"),
  cha: attrMeta("cha"),
};

export interface Hero {
  name: string;
  avatar?: string;
  xp: Record<Attribute, number>;
}

export interface CoinReward {
  tier: CoinTier;
  amount: number;
}

export interface Quest {
  id: string;
  title: string;
  attribute: Attribute;
  tier: CoinTier;
  minutes: number;
  completedAt?: number;
  createdAt: number;
  tags?: string[];
  coinReward?: CoinReward;
  goalId?: string;
  dueDate?: string; // YYYY-MM-DD
  order?: number;
  /** Claiming it creates the next one, due one period later. */
  repeat?: QuestRepeat;
}

export type QuestRepeat = "daily" | "weekly" | "monthly";

export interface Goal {
  id: string;
  title: string;
  current: number;
  target: number;
  unit: string;
  dueDate?: string; // YYYY-MM-DD
  order?: number;
  createdAt?: number;
}

export interface ShopItem {
  id: string;
  name: string;
  costTier: CoinTier;
  costAmount: number;
  description?: string;
}

export interface TimerState {
  startedAt: number;
  attribute: Attribute;
  label?: string;
  coinOverride?: CoinReward;
}

export interface Book {
  id: string;
  title: string;
  author?: string;
  totalPages: number;
  pagesRead: number;
  attribute: Attribute;
  finishedAt?: number;
  coverUrl?: string;
  url?: string;
  /** XP awarded per page read. Defaults to 1 when unset. */
  xpPerPage?: number;
  order?: number;
  /** High-water mark of pages that have already paid XP/bronze. */
  pagesRewarded?: number;
  /** True once the finish bonus has been paid (never re-paid). */
  finishRewarded?: boolean;
}

/** When a habit is expected: every day, on certain weekdays (0 = Sunday), or N times a week. */
export type HabitSchedule =
  { kind: "daily" } | { kind: "days"; days: number[] } | { kind: "weekly"; times: number };

export interface Habit {
  id: string;
  name: string;
  attribute: Attribute;
  xpPerCheck: number;
  streak: number;
  lastCheckedDate?: string;
  tags?: string[];
  coinReward?: CoinReward;
  dueDate?: string;
  order?: number;
  createdAt?: number;
  /** Unset means every day. */
  schedule?: HabitSchedule;
}

export type HabitLog = Record<string, Record<string, true>>;

export type Mood = 1 | 2 | 3 | 4 | 5;
export interface DailyNote {
  date: string; // YYYY-MM-DD
  title?: string;
  text: string;
  updatedAt: number;
}

export interface TrainingSession {
  id: string;
  name: string;
  attribute: Attribute;
  minutes: number;
  at: number;
}

export interface Purchase {
  id: string;
  itemId: string;
  name: string;
  tier: CoinTier;
  amount: number;
  at: number;
}

export interface UnlockedTrophy {
  id: string;
  at: number;
}

export type ThemeName =
  "stone" | "obsidian" | "verdant" | "royal" | "aurora" | "parchment" | "paper" | "mist";

export const DARK_THEMES: ThemeName[] = ["stone", "obsidian", "verdant", "royal", "aurora"];
export const LIGHT_THEMES: ThemeName[] = ["paper", "parchment", "mist"];

/** Themes from older versions, shown as their closest current theme. */
const OLD_THEMES: Record<string, ThemeName> = {
  ember: "stone",
  void: "obsidian",
  crimson: "stone",
  arcane: "obsidian",
  frost: "aurora",
  cyber: "royal",
  sepulcher: "parchment",
  solar: "paper",
};

export function themeOrDefault(theme: string | undefined): ThemeName {
  const all: string[] = [...DARK_THEMES, ...LIGHT_THEMES];
  if (theme && all.includes(theme)) return theme as ThemeName;
  return (theme && OLD_THEMES[theme]) || "stone";
}

export type FontName = "cinzel" | "modern" | "editorial" | "geometric";

/** Font pairings. Cinzel has no Cyrillic, so Russian headings fall back to Cormorant Garamond. */
export const FONT_OPTIONS: { id: FontName; label: string }[] = [
  { id: "cinzel", label: "Cinzel + Inter" },
  { id: "modern", label: "Inter" },
  { id: "editorial", label: "Playfair + Inter" },
  { id: "geometric", label: "Manrope" },
];

export function fontOrDefault(font: string | undefined): FontName {
  return FONT_OPTIONS.some((f) => f.id === font) ? (font as FontName) : "cinzel";
}

export interface Settings {
  theme: ThemeName;
  font?: FontName;
  sound: boolean;
  haptics: boolean;
  /** UI language: "en" | "ru" | "uz" (older saves may hold other codes, shown as English). */
  language?: string;
  /** Week start (YYYY-MM-DD) of the last weekly review opened. */
  reviewSeen?: string;
  /** The beginner tour was finished or skipped. */
  tourSeen?: boolean;
  /** Connected fitness apps, by provider id. */
  integrations?: Partial<Record<IntegrationId, Integration>>;
}

export type IntegrationId = "lyfta" | "github";
export const INTEGRATIONS: IntegrationId[] = ["lyfta", "github"];

export interface Integration {
  /** The user's personal API key for that app. Saved with their own Grit account only. */
  key: string;
  connectedAt: number;
  /** Workouts performed before this day (YYYY-MM-DD, UTC) are not imported. */
  since: string;
  lastSyncAt?: number;
  /** Ids of workouts already rewarded, newest last (capped), so a workout pays once. */
  imported: string[];
  /** Workouts imported in total. */
  count: number;
}

/** A finished workout pulled from a connected app. */
export interface ImportedWorkout {
  id: string;
  title: string;
  /** When it was performed, as the app reports it. */
  performedAt: string;
  /** Completed sets, used to size the reward. */
  sets: number;
}

export interface DailySnapshot {
  date: string;
  completedHabitIds: string[];
  missedHabitIds: string[];
}

export interface MonthlySnapshot {
  month: string; // YYYY-MM
  totalXp: number;
  questsCompleted: number;
  habitCheckRate: number; // 0..1
  moodAvg: number | null;
  trophiesEarned: number;
  topTag?: string;
}

export interface WeeklySnapshot {
  weekStart: string; // YYYY-MM-DD (Monday)
  totalXp: number;
  questsCompleted: number;
  habitCheckRate: number;
  moodAvg: number | null;
  trophiesEarned: number;
  topTag?: string;
  savedAt: number;
}

export interface YearlySnapshot {
  year: string; // YYYY
  totalXp: number;
  questsCompleted: number;
  habitCheckRate: number;
  moodAvg: number | null;
  trophiesEarned: number;
  topTag?: string;
  savedAt: number;
}

export interface GritState {
  hero: Hero;
  coins: Record<CoinTier, number>;
  quests: Quest[];
  goals: Goal[];
  shop: ShopItem[];
  timer: TimerState | null;
  library: Book[];
  habits: Habit[];
  habitLogs: HabitLog;
  dailyNotes: DailyNote[];
  training: TrainingSession[];
  trophies: UnlockedTrophy[];
  purchases: Purchase[];
  settings: Settings;
  dailySnapshots: DailySnapshot[];
  monthlySnapshots: MonthlySnapshot[];
  weeklySnapshots: WeeklySnapshot[];
  yearlySnapshots: YearlySnapshot[];
  lastRolloverDate?: string;
  lastWeeklySnapshotDate?: string; // last Sunday we ran the weekly snapshot job
  lastMonthlySnapshotKey?: string; // YYYY-MM we last ran the monthly snapshot job
  /** Streak freezes owned (each covers one missed day of one habit). */
  streakFreezes?: number;
  /** Days a freeze covered, by date then habit id. */
  frozenDays?: Record<string, Record<string, true>>;
  /** Highest level for which the +1 gold level-up bonus has been paid. */
  levelRewardedUpTo?: number;
  /** What each habit check actually paid, by date then habit id (refunded exactly on uncheck). */
  habitAwards?: Record<
    string,
    Record<string, { xp: number; attribute?: Attribute; tier: CoinTier; amount: number }>
  >;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "stone",
  font: "cinzel",
  sound: true,
  haptics: true,
};
