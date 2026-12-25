import { useSyncExternalStore } from "react";
import {
  DEFAULT_SETTINGS,
  type GritState,
  type Attribute,
  type Book,
  type CoinReward,
  type CoinTier,
  type DailyNote,
  type FontName,
  type Goal,
  type Habit,
  type Mood,
  type Quest,
  type Settings,
  type ShopItem,
  type ImportedWorkout,
  type Integration,
  type IntegrationId,
  type ThemeName,
} from "./types";
import { autoCoinReward, exchange } from "./exchange";
import { detectNewlyUnlocked, TROPHY_INDEX } from "./trophies";
import { feedback } from "./feedback";
import {
  computeMonthlySnapshot,
  computeWeeklySnapshot,
  computeYearlySnapshot,
  weekStartKey,
} from "./snapshots";
import { totalXp, xpToLevel } from "./leveling";
import { habitReward, questReward } from "./rewards";
import { monthKey, todayKey } from "./store-keys";
import { computeStreak, MAX_FREEZES, nextRepeatDate, type FrozenDays } from "./schedule";
import { connectCloud, disconnectCloud, notifyLocalChange, registerCloudAdapter } from "./cloud";

export { todayKey };
// Existing callers import these from the store.
export { connectCloud, disconnectCloud };

const KEY = "aegis.os.v2";
const LEGACY_KEY = "aegis.os.v1";

/** The rewards a new hero's shop starts with (also offered again when the shop is empty). */
export const STARTER_REWARDS: Omit<ShopItem, "id">[] = [
  {
    name: "Premium meal out",
    costTier: "gold",
    costAmount: 1,
    description: "A proper dinner somewhere good.",
  },
  {
    name: "1-hour game session",
    costTier: "silver",
    costAmount: 2,
    description: "Guilt-free play, fully earned.",
  },
  {
    name: "Movie night",
    costTier: "bronze",
    costAmount: 5,
    description: "Snacks, a film, no checking your phone.",
  },
];

const initial: GritState = {
  hero: {
    name: "Kaelen",
    xp: { str: 0, agi: 0, int: 0, vit: 0, cha: 0 },
  },
  coins: { gold: 0, silver: 0, bronze: 0 },
  quests: [
    {
      id: id(),
      title: "Deep Work: Ship the Quarterly Plan",
      attribute: "int",
      tier: "gold",
      minutes: 90,
      createdAt: Date.now(),
      tags: ["work"],
      order: 0,
    },
    {
      id: id(),
      title: "Strength Training — Full Body",
      attribute: "str",
      tier: "silver",
      minutes: 45,
      createdAt: Date.now(),
      tags: ["fitness"],
      order: 1,
    },
    {
      id: id(),
      title: "Tidy the Workshop",
      attribute: "vit",
      tier: "bronze",
      minutes: 20,
      createdAt: Date.now(),
      tags: ["chores"],
      order: 2,
    },
  ],
  goals: [
    { id: id(), title: "Master TypeScript", current: 85, target: 100, unit: "%", order: 0 },
    { id: id(), title: "Marathon Prep", current: 42, target: 100, unit: "km", order: 1 },
    { id: id(), title: "Financial Freedom", current: 12, target: 100, unit: "%", order: 2 },
  ],
  shop: STARTER_REWARDS.map((r) => ({ id: id(), ...r })),
  timer: null,
  library: [],
  habits: [],
  habitLogs: {},
  habitAwards: {},
  levelRewardedUpTo: 1,
  dailyNotes: [],
  training: [],
  trophies: [],
  purchases: [],
  settings: { ...DEFAULT_SETTINGS },
  dailySnapshots: [],
  monthlySnapshots: [],
  weeklySnapshots: [],
  yearlySnapshots: [],
};

function id() {
  return Math.random().toString(36).slice(2, 10);
}

let state: GritState = initial;
const listeners = new Set<() => void>();

type ToastListener = (title: string) => void;
const toastListeners = new Set<ToastListener>();
export function onTrophyUnlocked(fn: ToastListener) {
  toastListeners.add(fn);
  return () => {
    toastListeners.delete(fn);
  };
}

type LevelUpListener = (info: { newLevel: number; prevLevel: number }) => void;
const levelUpListeners = new Set<LevelUpListener>();
export function onLevelUp(fn: LevelUpListener) {
  levelUpListeners.add(fn);
  return () => {
    levelUpListeners.delete(fn);
  };
}

function ensureShape(parsed: Partial<GritState>): GritState {
  const { journal: _j, ...rest } = parsed as Partial<GritState> & { journal?: unknown };
  void _j;
  const out: GritState = {
    ...initial,
    ...rest,
    hero: { ...initial.hero, ...(parsed.hero ?? {}) },
    coins: { ...initial.coins, ...(parsed.coins ?? {}) },
    library: parsed.library ?? [],
    habits: parsed.habits ?? [],
    habitLogs: parsed.habitLogs ?? {},
    habitAwards: parsed.habitAwards ?? {},
    levelRewardedUpTo:
      parsed.levelRewardedUpTo ?? xpToLevel(totalXp({ ...initial.hero, ...(parsed.hero ?? {}) })),
    dailyNotes: parsed.dailyNotes ?? [],
    training: parsed.training ?? [],
    trophies: parsed.trophies ?? [],
    purchases: parsed.purchases ?? [],
    // Pre-Grit saves carry a `backup` settings block; manual backups are gone, so drop it.
    settings: (({ backup: _drop, ...rest }) => ({ ...DEFAULT_SETTINGS, ...rest }))(
      (parsed.settings ?? {}) as Partial<Settings> & { backup?: unknown },
    ),
    dailySnapshots: parsed.dailySnapshots ?? [],
    monthlySnapshots: parsed.monthlySnapshots ?? [],
    weeklySnapshots: parsed.weeklySnapshots ?? [],
    yearlySnapshots: parsed.yearlySnapshots ?? [],
  };
  // Backfill order field by current index
  out.quests = out.quests.map((q, i) => (q.order === undefined ? { ...q, order: i } : q));
  out.habits = out.habits.map((h, i) => (h.order === undefined ? { ...h, order: i } : h));
  out.goals = out.goals.map((g, i) => (g.order === undefined ? { ...g, order: i } : g));
  out.library = out.library.map((b, i) => (b.order === undefined ? { ...b, order: i } : b));
  // Heroes from before the beginner tour existed already know the app: never show it to them.
  // (A new hero starts with sample quests and goals, so those don't count.)
  const started =
    out.habits.length > 0 ||
    out.library.length > 0 ||
    out.trophies.length > 0 ||
    totalXp(out.hero) > 0 ||
    out.quests.some((q) => q.completedAt);
  if (out.settings.tourSeen === undefined && started) {
    out.settings = { ...out.settings, tourSeen: true };
  }
  return out;
}

function load(): GritState {
  if (typeof window === "undefined") return initial;
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw) as Partial<GritState>;
    return ensureShape(parsed);
  } catch {
    return initial;
  }
}

// ---- Cloud sync (see ./cloud.ts) ----
registerCloudAdapter({
  getState: () => state,
  replace(raw) {
    state = ensureShape(raw && typeof raw === "object" ? (raw as Partial<GritState>) : {});
    listeners.forEach((l) => l());
  },
  legacy: () => load(),
  reset() {
    state = initial;
    listeners.forEach((l) => l());
  },
});

function persist() {
  notifyLocalChange();
}

function emit() {
  persist();
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

function getSnapshot() {
  return state;
}

function getServerSnapshot() {
  return initial;
}

export function useGrit() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

function set(next: GritState) {
  const prevLevel = xpToLevel(totalXp(state.hero));
  const newlyUnlocked = detectNewlyUnlocked(next);
  if (newlyUnlocked.length > 0) {
    next = { ...next, trophies: [...next.trophies, ...newlyUnlocked] };
  }
  state = next;
  emit();
  if (newlyUnlocked.length > 0) {
    feedback.trophy(state.settings);
    for (const t of newlyUnlocked) {
      const def = TROPHY_INDEX.get(t.id);
      if (def) toastListeners.forEach((l) => l(def.title));
    }
  }
  // Detect level up: +1 gold per level above the paid high-water mark only
  const newLevel = xpToLevel(totalXp(state.hero));
  const rewardedUpTo = state.levelRewardedUpTo ?? prevLevel;
  if (newLevel > rewardedUpTo) {
    const gain = newLevel - rewardedUpTo;
    state = {
      ...state,
      levelRewardedUpTo: newLevel,
      coins: { ...state.coins, gold: state.coins.gold + gain },
    };
    persist();
    listeners.forEach((l) => l());
    levelUpListeners.forEach((l) => l({ newLevel, prevLevel: rewardedUpTo }));
  }
}

/**
 * Consecutive-day streak for a habit, derived from the logs. Walks back from today;
 * if today is unchecked it starts from yesterday so an in-progress day doesn't break it.
 */
export function recomputeStreak(
  habitLogs: GritState["habitLogs"],
  habitId: string,
  today: string,
  habit?: Pick<Habit, "schedule">,
  frozen?: FrozenDays,
): { streak: number; lastCheckedDate?: string } {
  return computeStreak({ id: habitId, schedule: habit?.schedule }, habitLogs, frozen, today);
}

function awardCoinReward(coins: Record<CoinTier, number>, reward: CoinReward) {
  return { ...coins, [reward.tier]: coins[reward.tier] + reward.amount };
}

export type RemovableKind = "habit" | "quest" | "goal" | "book" | "shop";
const REMOVABLE = {
  habit: "habits",
  quest: "quests",
  goal: "goals",
  book: "library",
  shop: "shop",
} as const satisfies Record<RemovableKind, keyof GritState>;

/** Silver coins one streak freeze costs. */
export const FREEZE_COST = 2;

/** XP for one GitHub push (the fetcher already caps pushes per day). */
export const PUSH_XP = 10;

/** What each connected app trains, and how much one imported item is worth. */
export const PROVIDER_REWARD: Record<
  IntegrationId,
  { attribute: Attribute; xp: (n: number) => number }
> = {
  lyfta: { attribute: "str", xp: (sets) => workoutXp(sets) },
  github: { attribute: "int", xp: () => PUSH_XP },
};

/** XP for one imported workout: 20 for showing up plus 2 per completed set, up to 80. */
export function workoutXp(sets: number): number {
  return Math.min(80, 20 + 2 * Math.max(0, Math.floor(sets)));
}

/** Adds a dated XP session (focus time), keeping the newest 1000. */
function logSession(
  training: GritState["training"],
  name: string,
  attribute: Attribute,
  minutes: number,
): GritState["training"] {
  return [...training, { id: id(), name, attribute, minutes, at: Date.now() }].slice(-1000);
}

function mergeDays(a: FrozenDays = {}, b: FrozenDays = {}): FrozenDays {
  const out: FrozenDays = { ...a };
  for (const [day, ids] of Object.entries(b)) out[day] = { ...(out[day] ?? {}), ...ids };
  return out;
}

function nextOrder<T extends { order?: number }>(arr: T[]): number {
  return arr.reduce((m, x) => Math.max(m, x.order ?? 0), -1) + 1;
}

export const grit = {
  getState() {
    return state;
  },
  subscribe(l: () => void) {
    return subscribe(l);
  },
  setHero(patch: Partial<{ name: string; avatar: string | undefined }>) {
    set({
      ...state,
      hero: {
        ...state.hero,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...("avatar" in patch ? { avatar: patch.avatar } : {}),
      },
    });
  },
  setSettings(patch: Partial<Settings>) {
    set({ ...state, settings: { ...state.settings, ...patch } });
  },
  setIntegration(provider: IntegrationId, value: Integration | null) {
    const next = { ...(state.settings.integrations ?? {}) };
    if (value) next[provider] = value;
    else delete next[provider];
    set({ ...state, settings: { ...state.settings, integrations: next } });
  },
  /**
   * Reward workouts from a connected app: STR XP (see workoutXp), the usual coins for that
   * much XP, and a training entry. Workouts already imported are skipped. Returns what was new.
   */
  importWorkouts(
    provider: IntegrationId,
    workouts: ImportedWorkout[],
  ): { count: number; xp: number } {
    const link = state.settings.integrations?.[provider];
    if (!link) return { count: 0, xp: 0 };
    const seen = new Set(link.imported);
    // Skip ones already paid, and repeats within this batch (pages can overlap).
    const fresh = workouts.filter((w) => {
      if (seen.has(w.id)) return false;
      seen.add(w.id);
      return true;
    });
    let xp = 0;
    let coins = state.coins;
    const training = [...state.training];
    const reward = PROVIDER_REWARD[provider];
    for (const w of fresh) {
      const gain = reward.xp(w.sets);
      xp += gain;
      coins = awardCoinReward(coins, autoCoinReward(gain));
      const at = Date.parse(w.performedAt);
      training.push({
        id: id(),
        name: w.title,
        attribute: reward.attribute,
        minutes: gain,
        at: Number.isNaN(at) ? Date.now() : at,
      });
    }
    const imported = [...link.imported, ...fresh.map((w) => w.id)].slice(-500);
    set({
      ...state,
      hero: fresh.length
        ? {
            ...state.hero,
            xp: { ...state.hero.xp, [reward.attribute]: state.hero.xp[reward.attribute] + xp },
          }
        : state.hero,
      coins,
      training,
      settings: {
        ...state.settings,
        integrations: {
          ...state.settings.integrations,
          [provider]: {
            ...link,
            imported,
            count: link.count + fresh.length,
            lastSyncAt: Date.now(),
          },
        },
      },
    });
    if (fresh.length) feedback.coinClink(state.settings);
    return { count: fresh.length, xp };
  },
  setTheme(theme: ThemeName) {
    grit.setSettings({ theme });
  },
  setFont(font: FontName) {
    grit.setSettings({ font });
  },
  applyRollover(patch: {
    habits: Habit[];
    dailySnapshots: GritState["dailySnapshots"];
    monthlySnapshots?: GritState["monthlySnapshots"];
    lastRolloverDate: string;
    frozenDays?: FrozenDays;
    streakFreezes?: number;
  }) {
    set({
      ...state,
      frozenDays: patch.frozenDays ?? state.frozenDays,
      streakFreezes: patch.streakFreezes ?? state.streakFreezes,
      habits: patch.habits,
      dailySnapshots: patch.dailySnapshots,
      monthlySnapshots: patch.monthlySnapshots ?? state.monthlySnapshots,
      lastRolloverDate: patch.lastRolloverDate,
    });
  },
  setLastWeeklySnapshotDate(d: string) {
    set({ ...state, lastWeeklySnapshotDate: d });
  },
  setLastMonthlySnapshotKey(k: string) {
    set({ ...state, lastMonthlySnapshotKey: k });
  },
  addXp(attr: Attribute, amount: number) {
    if (amount <= 0) return;
    set({
      ...state,
      hero: { ...state.hero, xp: { ...state.hero.xp, [attr]: state.hero.xp[attr] + amount } },
    });
  },
  addCoin(tier: CoinTier, amount = 1) {
    set({ ...state, coins: { ...state.coins, [tier]: Math.max(0, state.coins[tier] + amount) } });
    feedback.coinClink(state.settings);
  },
  exchange(from: CoinTier, to: CoinTier, amount: number) {
    const r = exchange(state.coins, from, to, amount);
    if (!r.ok) return r;
    set({ ...state, coins: r.coins });
    return { ok: true as const, gained: r.gained };
  },
  // Quests
  addQuest(q: Omit<Quest, "id" | "createdAt" | "order">) {
    set({
      ...state,
      quests: [
        { ...q, id: id(), createdAt: Date.now(), order: nextOrder(state.quests) },
        ...state.quests,
      ],
    });
  },
  updateQuest(qid: string, patch: Partial<Quest>) {
    set({ ...state, quests: state.quests.map((q) => (q.id === qid ? { ...q, ...patch } : q)) });
  },
  completeQuest(qid: string) {
    const q = state.quests.find((x) => x.id === qid);
    if (!q || q.completedAt) return;
    const reward = questReward(q);
    const today = todayKey();
    const quests = state.quests.map((x) => (x.id === qid ? { ...x, completedAt: Date.now() } : x));
    if (q.repeat) {
      // A repeating quest comes back, due one period later.
      quests.unshift({
        ...q,
        id: id(),
        createdAt: Date.now(),
        completedAt: undefined,
        order: nextOrder(state.quests),
        dueDate: nextRepeatDate(q.dueDate ?? today, q.repeat, today),
      });
    }
    set({
      ...state,
      quests,
      hero: {
        ...state.hero,
        xp: { ...state.hero.xp, [q.attribute]: state.hero.xp[q.attribute] + q.minutes },
      },
      coins: awardCoinReward(state.coins, reward),
    });
    feedback.coinClink(state.settings);
  },
  deleteQuest(qid: string) {
    set({ ...state, quests: state.quests.filter((q) => q.id !== qid) });
  },
  reorderQuests(orderedIds: string[]) {
    const indexOf = new Map(orderedIds.map((id, i) => [id, i]));
    set({
      ...state,
      quests: state.quests.map((q) => ({ ...q, order: indexOf.get(q.id) ?? q.order ?? 0 })),
    });
  },
  // Goals
  addGoal(g: Omit<Goal, "id" | "order" | "createdAt">) {
    set({
      ...state,
      goals: [
        ...state.goals,
        { ...g, id: id(), createdAt: Date.now(), order: nextOrder(state.goals) },
      ],
    });
  },
  bumpGoal(gid: string, delta: number) {
    set({
      ...state,
      goals: state.goals.map((g) =>
        g.id === gid ? { ...g, current: Math.max(0, Math.min(g.target, g.current + delta)) } : g,
      ),
    });
  },
  updateGoal(gid: string, patch: Partial<Omit<Goal, "id">>) {
    set({ ...state, goals: state.goals.map((g) => (g.id === gid ? { ...g, ...patch } : g)) });
  },
  deleteGoal(gid: string) {
    set({ ...state, goals: state.goals.filter((g) => g.id !== gid) });
  },
  reorderGoals(orderedIds: string[]) {
    const indexOf = new Map(orderedIds.map((id, i) => [id, i]));
    set({
      ...state,
      goals: state.goals.map((g) => ({ ...g, order: indexOf.get(g.id) ?? g.order ?? 0 })),
    });
  },
  // Shop
  addShopItem(item: Omit<ShopItem, "id">) {
    set({ ...state, shop: [...state.shop, { ...item, id: id() }] });
  },
  deleteShopItem(sid: string) {
    set({ ...state, shop: state.shop.filter((s) => s.id !== sid) });
  },
  buyShopItem(sid: string): { ok: boolean; reason?: string } {
    const item = state.shop.find((s) => s.id === sid);
    if (!item) return { ok: false, reason: tNow("err.itemNotFound") };
    if (state.coins[item.costTier] < item.costAmount) {
      return {
        ok: false,
        reason: tNow("err.notEnoughCoins", { tier: tNow(`coin.${item.costTier}` as MessageKey) }),
      };
    }
    set({
      ...state,
      coins: { ...state.coins, [item.costTier]: state.coins[item.costTier] - item.costAmount },
      purchases: [
        {
          id: id(),
          itemId: item.id,
          name: item.name,
          tier: item.costTier,
          amount: item.costAmount,
          at: Date.now(),
        },
        ...state.purchases,
      ].slice(0, 200),
    });
    return { ok: true };
  },
  // Timer
  startTimer(attr: Attribute, label?: string) {
    set({ ...state, timer: { startedAt: Date.now(), attribute: attr, label } });
  },
  setTimerCoinOverride(override: CoinReward | null) {
    if (!state.timer) return;
    const next = { ...state.timer };
    if (override) next.coinOverride = override;
    else delete next.coinOverride;
    set({ ...state, timer: next });
  },
  stopTimer(): { minutes: number; attribute: Attribute; tier: CoinTier; coins: number } | null {
    const t = state.timer;
    if (!t) return null;
    const minutes = Math.max(0, Math.floor((Date.now() - t.startedAt) / 60000));
    const reward = t.coinOverride ?? autoCoinReward(minutes);
    set({
      ...state,
      timer: null,
      training:
        minutes > 0
          ? logSession(state.training, t.label || "Focus", t.attribute, minutes)
          : state.training,
      hero: {
        ...state.hero,
        xp: { ...state.hero.xp, [t.attribute]: state.hero.xp[t.attribute] + minutes },
      },
      coins: reward.amount > 0 ? awardCoinReward(state.coins, reward) : state.coins,
    });
    if (minutes > 0) feedback.coinClink(state.settings);
    return { minutes, attribute: t.attribute, tier: reward.tier, coins: reward.amount };
  },
  cancelTimer() {
    set({ ...state, timer: null });
  },
  logManual(attr: Attribute, minutes: number, override?: CoinReward) {
    if (minutes <= 0) return;
    const reward = override ?? autoCoinReward(minutes);
    set({
      ...state,
      training: logSession(state.training, "Focus", attr, minutes),
      hero: { ...state.hero, xp: { ...state.hero.xp, [attr]: state.hero.xp[attr] + minutes } },
      coins: reward.amount > 0 ? awardCoinReward(state.coins, reward) : state.coins,
    });
    feedback.coinClink(state.settings);
  },
  // Library
  addBook(b: Omit<Book, "id" | "pagesRead" | "order">) {
    set({
      ...state,
      library: [
        { ...b, id: id(), pagesRead: 0, order: nextOrder(state.library) },
        ...state.library,
      ],
    });
  },
  updateBook(bookId: string, patch: Partial<Omit<Book, "id">>) {
    set({
      ...state,
      library: state.library.map((b) => {
        if (b.id !== bookId) return b;
        const next = { ...b, ...patch };
        // Edits never pay out and never lower the rewarded marks; raising pagesRead by edit
        // forfeits payment for those pages.
        next.pagesRewarded = Math.max(b.pagesRewarded ?? b.pagesRead, next.pagesRead);
        next.finishRewarded =
          (b.finishRewarded ?? !!b.finishedAt) || next.pagesRead >= next.totalPages;
        return next;
      }),
    });
  },
  reorderBooks(orderedIds: string[]) {
    const indexOf = new Map(orderedIds.map((id, i) => [id, i]));
    set({
      ...state,
      library: state.library.map((b) => ({ ...b, order: indexOf.get(b.id) ?? b.order ?? 0 })),
    });
  },

  logPages(bookId: string, pages: number) {
    if (pages <= 0) return;
    const book = state.library.find((b) => b.id === bookId);
    if (!book) return;
    const nextRead = Math.min(book.totalPages, book.pagesRead + pages);
    // Only pages above the high-water mark pay (legacy books: pages read so far count as paid).
    const prevRewarded = book.pagesRewarded ?? book.pagesRead;
    const nextRewarded = Math.max(prevRewarded, nextRead);
    const xpPerPage = Math.max(0, book.xpPerPage ?? 1);
    const xpGained = (nextRewarded - prevRewarded) * xpPerPage;
    const finishPaid = book.finishRewarded ?? !!book.finishedAt;
    const justFinished = nextRead >= book.totalPages && !book.finishedAt;
    const payFinish = justFinished && !finishPaid;

    // Auto-award: 1 bronze per 10 pages, based on delta of floor(rewarded/10)
    const bronzeDelta = Math.max(0, Math.floor(nextRewarded / 10) - Math.floor(prevRewarded / 10));

    set({
      ...state,
      library: state.library.map((b) =>
        b.id === bookId
          ? {
              ...b,
              pagesRead: nextRead,
              pagesRewarded: nextRewarded,
              finishRewarded: finishPaid || payFinish,
              finishedAt: justFinished ? Date.now() : b.finishedAt,
            }
          : b,
      ),
      hero: {
        ...state.hero,
        xp: { ...state.hero.xp, [book.attribute]: state.hero.xp[book.attribute] + xpGained },
      },
      coins: {
        ...state.coins,
        bronze: state.coins.bronze + bronzeDelta,
        silver: state.coins.silver + (payFinish ? 1 : 0),
      },
    });
    if (payFinish || bronzeDelta > 0) feedback.coinClink(state.settings);
  },

  deleteBook(bookId: string) {
    set({ ...state, library: state.library.filter((b) => b.id !== bookId) });
  },
  // Habits
  addHabit(h: Omit<Habit, "id" | "streak" | "lastCheckedDate" | "order" | "createdAt">) {
    set({
      ...state,
      habits: [
        ...state.habits,
        { ...h, id: id(), streak: 0, createdAt: Date.now(), order: nextOrder(state.habits) },
      ],
    });
  },
  updateHabit(hid: string, patch: Partial<Habit>) {
    const today = todayKey();
    set({
      ...state,
      habits: state.habits.map((h) => {
        if (h.id !== hid) return h;
        const next = { ...h, ...patch };
        // A new schedule changes which days count, so the streak is worked out again.
        return "schedule" in patch
          ? { ...next, ...computeStreak(next, state.habitLogs, state.frozenDays, today) }
          : next;
      }),
    });
  },
  /** Buys one streak freeze for FREEZE_COST silver, up to MAX_FREEZES held. */
  buyFreeze(): { ok: boolean; reason?: string } {
    const have = state.streakFreezes ?? 0;
    if (have >= MAX_FREEZES) return { ok: false, reason: tNow("freeze.full", { n: MAX_FREEZES }) };
    if (state.coins.silver < FREEZE_COST) {
      return { ok: false, reason: tNow("err.notEnoughCoins", { tier: tNow("coin.silver") }) };
    }
    set({
      ...state,
      streakFreezes: have + 1,
      coins: { ...state.coins, silver: state.coins.silver - FREEZE_COST },
      purchases: [
        {
          id: id(),
          itemId: "streak-freeze",
          name: tNow("freeze.name"),
          tier: "silver" as const,
          amount: FREEZE_COST,
          at: Date.now(),
        },
        ...state.purchases,
      ].slice(0, 200),
    });
    feedback.coinClink(state.settings);
    return { ok: true };
  },
  reorderHabits(orderedIds: string[]) {
    const indexOf = new Map(orderedIds.map((id, i) => [id, i]));
    set({
      ...state,
      habits: state.habits.map((h) => ({ ...h, order: indexOf.get(h.id) ?? h.order ?? 0 })),
    });
  },
  toggleHabit(habitId: string, date: string = todayKey()): { ok: boolean; reason?: string } {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return { ok: false, reason: tNow("err.habitNotFound") };
    const log = { ...(state.habitLogs[date] ?? {}) };
    const awardsForDay = { ...(state.habitAwards?.[date] ?? {}) };
    const today = todayKey();

    if (log[habitId]) {
      const current = habitReward(habit);
      const paid = awardsForDay[habitId] ?? {
        xp: habit.xpPerCheck,
        attribute: habit.attribute,
        tier: current.tier,
        amount: current.amount,
      };
      const paidAttr = paid.attribute ?? habit.attribute;
      if (state.hero.xp[paidAttr] < paid.xp) {
        return { ok: false, reason: tNow("err.undoXp") };
      }
      if (state.coins[paid.tier] < paid.amount) {
        return {
          ok: false,
          reason: tNow("err.undoCoins", { tier: tNow(`coin.${paid.tier}` as MessageKey) }),
        };
      }
      delete log[habitId];
      delete awardsForDay[habitId];
      const habitLogs = { ...state.habitLogs, [date]: log };
      if (Object.keys(log).length === 0) delete habitLogs[date];
      const habitAwards = { ...(state.habitAwards ?? {}), [date]: awardsForDay };
      if (Object.keys(awardsForDay).length === 0) delete habitAwards[date];
      const streakInfo = recomputeStreak(habitLogs, habitId, today, habit, state.frozenDays);
      set({
        ...state,
        habits: state.habits.map((h) => (h.id === habitId ? { ...h, ...streakInfo } : h)),
        habitLogs,
        habitAwards,
        hero: {
          ...state.hero,
          xp: { ...state.hero.xp, [paidAttr]: state.hero.xp[paidAttr] - paid.xp },
        },
        coins: { ...state.coins, [paid.tier]: state.coins[paid.tier] - paid.amount },
      });
      return { ok: true };
    }

    const reward = habitReward(habit);
    log[habitId] = true;
    awardsForDay[habitId] = {
      xp: habit.xpPerCheck,
      attribute: habit.attribute,
      tier: reward.tier,
      amount: reward.amount,
    };
    const habitLogs = { ...state.habitLogs, [date]: log };
    const streakInfo = recomputeStreak(habitLogs, habitId, today, habit, state.frozenDays);
    set({
      ...state,
      habits: state.habits.map((h) => (h.id === habitId ? { ...h, ...streakInfo } : h)),
      habitLogs,
      habitAwards: { ...(state.habitAwards ?? {}), [date]: awardsForDay },
      hero: {
        ...state.hero,
        xp: {
          ...state.hero.xp,
          [habit.attribute]: state.hero.xp[habit.attribute] + habit.xpPerCheck,
        },
      },
      coins: awardCoinReward(state.coins, reward),
    });
    feedback.coinClink(state.settings);
    return { ok: true };
  },
  toggleHabitToday(habitId: string) {
    return grit.toggleHabit(habitId, todayKey());
  },
  /**
   * Deletes a habit, quest, goal, book or reward and returns a function that puts it back
   * exactly where it was (for the Undo button). Returns null if there was nothing to delete.
   */
  remove(kind: RemovableKind, itemId: string): (() => void) | null {
    const key = REMOVABLE[kind];
    const list = state[key] as Array<{ id: string }>;
    const index = list.findIndex((x) => x.id === itemId);
    if (index < 0) return null;
    const item = list[index];
    const awards: NonNullable<GritState["habitAwards"]> = {};
    if (kind === "habit") {
      for (const [date, day] of Object.entries(state.habitAwards ?? {})) {
        if (day[itemId]) awards[date] = { [itemId]: day[itemId] };
      }
      grit.deleteHabit(itemId);
    } else {
      set({ ...state, [key]: list.filter((x) => x.id !== itemId) });
    }
    return () => {
      const now = state[key] as Array<{ id: string }>;
      if (now.some((x) => x.id === itemId)) return;
      const back = [...now];
      back.splice(Math.min(index, back.length), 0, item);
      const habitAwards = { ...(state.habitAwards ?? {}) };
      for (const [date, day] of Object.entries(awards)) {
        habitAwards[date] = { ...(habitAwards[date] ?? {}), ...day };
      }
      set({ ...state, [key]: back, habitAwards });
    };
  },
  deleteHabit(habitId: string) {
    const habitAwards: NonNullable<GritState["habitAwards"]> = {};
    for (const [date, day] of Object.entries(state.habitAwards ?? {})) {
      const { [habitId]: _drop, ...rest } = day;
      void _drop;
      if (Object.keys(rest).length > 0) habitAwards[date] = rest;
    }
    set({ ...state, habits: state.habits.filter((h) => h.id !== habitId), habitAwards });
  },
  // Daily Notes
  saveDailyNote(date: string, text: string, title?: string) {
    const existing = state.dailyNotes.find((n) => n.date === date);
    if (!text.trim() && !title?.trim()) {
      // delete if both empty
      if (existing) {
        set({ ...state, dailyNotes: state.dailyNotes.filter((n) => n.date !== date) });
      }
      return;
    }
    const note: DailyNote = {
      date,
      text: text.trim(),
      title: title?.trim() || undefined,
      updatedAt: Date.now(),
    };
    set({
      ...state,
      dailyNotes: existing
        ? state.dailyNotes.map((n) => (n.date === date ? note : n))
        : [...state.dailyNotes, note],
    });
  },
  deleteDailyNote(date: string) {
    set({ ...state, dailyNotes: state.dailyNotes.filter((n) => n.date !== date) });
  },
  // Training (removed — kept noop for back-compat callers)
  resetAll() {
    set(initial);
  },
  saveWeeklySnapshot(ws: string = weekStartKey()) {
    const snap = computeWeeklySnapshot(state, ws);
    const existing = state.weeklySnapshots.filter((s) => s.weekStart !== ws);
    set({ ...state, weeklySnapshots: [...existing, snap].slice(-104) });
    return snap;
  },
  saveMonthlySnapshot(month: string = monthKey()) {
    const snap = computeMonthlySnapshot(state, month);
    const existing = state.monthlySnapshots.filter((s) => s.month !== month);
    set({ ...state, monthlySnapshots: [...existing, snap].slice(-60) });
    return snap;
  },
  saveYearlySnapshot() {
    const year = String(new Date().getFullYear());
    const snap = computeYearlySnapshot(state, year);
    const existing = state.yearlySnapshots.filter((s) => s.year !== year);
    set({ ...state, yearlySnapshots: [...existing, snap].slice(-20) });
    return snap;
  },
  replaceState(next: GritState) {
    set(ensureShape(next));
  },
  mergeState(incoming: GritState) {
    const mergeById = <T extends { id: string }>(a: T[], b: T[]): T[] => {
      const map = new Map<string, T>();
      [...a, ...b].forEach((x) => map.set(x.id, x));
      return Array.from(map.values());
    };
    const mergedHabitLogs: Record<string, Record<string, true>> = { ...state.habitLogs };
    for (const [day, log] of Object.entries(incoming.habitLogs ?? {})) {
      mergedHabitLogs[day] = { ...(mergedHabitLogs[day] ?? {}), ...log };
    }
    const maxXp = (a: number, b: number) => Math.max(a, b);
    set({
      ...state,
      hero: {
        ...state.hero,
        name: state.hero.name || incoming.hero?.name || initial.hero.name,
        avatar: state.hero.avatar ?? incoming.hero?.avatar,
        xp: {
          str: maxXp(state.hero.xp.str, incoming.hero?.xp?.str ?? 0),
          agi: maxXp(state.hero.xp.agi, incoming.hero?.xp?.agi ?? 0),
          int: maxXp(state.hero.xp.int, incoming.hero?.xp?.int ?? 0),
          vit: maxXp(state.hero.xp.vit, incoming.hero?.xp?.vit ?? 0),
          cha: maxXp(state.hero.xp.cha, incoming.hero?.xp?.cha ?? 0),
        },
      },
      coins: {
        gold: Math.max(state.coins.gold, incoming.coins?.gold ?? 0),
        silver: Math.max(state.coins.silver, incoming.coins?.silver ?? 0),
        bronze: Math.max(state.coins.bronze, incoming.coins?.bronze ?? 0),
      },
      quests: mergeById(state.quests, incoming.quests ?? []),
      goals: mergeById(state.goals, incoming.goals ?? []),
      shop: mergeById(state.shop, incoming.shop ?? []),
      library: mergeById(state.library, incoming.library ?? []),
      habits: mergeById(state.habits, incoming.habits ?? []),
      habitLogs: mergedHabitLogs,
      dailyNotes: [
        ...(incoming.dailyNotes ?? []),
        ...state.dailyNotes.filter(
          (n) => !(incoming.dailyNotes ?? []).find((m) => m.date === n.date),
        ),
      ],
      training: mergeById(state.training, incoming.training ?? []),
      trophies: mergeById(state.trophies, incoming.trophies ?? []),
      purchases: mergeById(state.purchases, incoming.purchases ?? []),
      streakFreezes: Math.max(state.streakFreezes ?? 0, incoming.streakFreezes ?? 0),
      frozenDays: mergeDays(state.frozenDays, incoming.frozenDays),
    });
  },
};

export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

import type { TimerState } from "./types";
import { tNow, type MessageKey } from "@/lib/i18n";
export type TimerSnapshot = TimerState | null;
