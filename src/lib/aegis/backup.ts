import { z } from "zod";
import type { AegisState, CoinTier } from "./types";
import { aegis } from "./store";
import { CURRENT_VERSION, migrate, type MigrationResult } from "./migrations";
import { decryptJSON, encryptJSON, isEncryptedEnvelope, type EncryptedEnvelope } from "./crypto";

export const VAULT_VERSION = CURRENT_VERSION;
export const VAULT_APP = "aegis.os";

export type VaultFile = {
  app: typeof VAULT_APP;
  version: number;
  exportedAt: string;
  state: AegisState;
};

const CoinReward = z.object({
  tier: z.enum(["gold", "silver", "bronze"] as const),
  amount: z.number().int().min(0).max(99999),
});

const QuestSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(300),
  attribute: z.enum(["str", "agi", "int", "vit", "cha"] as const),
  tier: z.enum(["gold", "silver", "bronze"] as const),
  minutes: z.number().int().min(0).max(100000),
  completedAt: z.number().optional(),
  createdAt: z.number(),
  tags: z.array(z.string().min(1).max(24)).max(10).optional(),
  coinReward: CoinReward.optional(),
  goalId: z.string().optional(),
  dueDate: z.string().optional(),
  order: z.number().optional(),
});

const HabitSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(200),
  attribute: z.enum(["str", "agi", "int", "vit", "cha"] as const),
  xpPerCheck: z.number().min(0).max(10000),
  streak: z.number().min(0),
  lastCheckedDate: z.string().optional(),
  tags: z.array(z.string().min(1).max(24)).max(10).optional(),
  coinReward: CoinReward.optional(),
  dueDate: z.string().optional(),
  order: z.number().optional(),
  createdAt: z.number().optional(),
});

const GoalSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  current: z.number(),
  target: z.number().min(0),
  unit: z.string().max(20),
  dueDate: z.string().optional(),
  order: z.number().optional(),
  createdAt: z.number().optional(),
});

const ShopSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(200),
  costTier: z.enum(["gold", "silver", "bronze"] as const),
  costAmount: z.number().int().min(0).max(10000),
  description: z.string().max(500).optional(),
});

const BookSchema = z.object({
  id: z.string(),
  title: z.string(),
  author: z.string().optional(),
  totalPages: z.number().min(1),
  pagesRead: z.number().min(0),
  attribute: z.enum(["str", "agi", "int", "vit", "cha"] as const),
  finishedAt: z.number().optional(),
  coverUrl: z.string().optional(),
  url: z.string().optional(),
  xpPerPage: z.number().optional(),
  order: z.number().optional(),
  pagesRewarded: z.number().optional(),
  finishRewarded: z.boolean().optional(),
});

const TrainingSchema = z.object({
  id: z.string(),
  name: z.string(),
  attribute: z.enum(["str", "agi", "int", "vit", "cha"] as const),
  minutes: z.number().min(0),
  at: z.number(),
});

const DailyNoteSchema = z.object({
  date: z.string().min(1),
  title: z.string().max(200).optional(),
  text: z.string().max(20000),
  updatedAt: z.number(),
});

const TrophySchema = z.object({ id: z.string(), at: z.number() });
const PurchaseSchema = z.object({
  id: z.string(),
  itemId: z.string(),
  name: z.string(),
  tier: z.enum(["gold", "silver", "bronze"] as const),
  amount: z.number(),
  at: z.number(),
});

const SettingsSchema = z.object({
  theme: z
    .enum([
      "stone",
      "obsidian",
      "verdant",
      "royal",
      "ember",
      "aurora",
      "parchment",
      "void",
      "crimson",
      "arcane",
      "frost",
      "sepulcher",
      "solar",
      "cyber",
    ])
    .default("stone"),
  font: z.enum(["cinzel", "modern", "serif", "mono", "display"]).optional(),
  sound: z.boolean().default(true),
  haptics: z.boolean().default(true),
  backup: z
    .object({
      schedule: z.enum(["off", "daily", "weekly"]).default("off"),
      lastRun: z.number().optional(),
      encrypt: z.boolean().default(false),
    })
    .default({ schedule: "off", encrypt: false }),
});

const DailySnapshotSchema = z.object({
  date: z.string(),
  completedHabitIds: z.array(z.string()),
  missedHabitIds: z.array(z.string()),
});

const StateSchema = z.object({
  hero: z.object({
    name: z.string().min(1).max(60),
    avatar: z.string().max(200_000).optional(),
    xp: z.object({
      str: z.number(),
      agi: z.number(),
      int: z.number(),
      vit: z.number(),
      cha: z.number(),
    }),
  }),
  coins: z.object({
    gold: z.number().min(0),
    silver: z.number().min(0),
    bronze: z.number().min(0),
  }),
  quests: z.array(z.unknown()),
  goals: z.array(z.unknown()),
  shop: z.array(z.unknown()),
  timer: z.any().nullable(),
  library: z.array(z.unknown()),
  habits: z.array(z.unknown()),
  habitLogs: z.record(z.record(z.literal(true))),
  training: z.array(z.unknown()),
  trophies: z.array(z.unknown()),
  purchases: z.array(z.unknown()),
  dailyNotes: z.array(DailyNoteSchema).optional(),
  settings: SettingsSchema.optional(),
  dailySnapshots: z.array(DailySnapshotSchema).optional(),
  lastRolloverDate: z.string().optional(),
  levelRewardedUpTo: z.number().optional(),
  habitAwards: z
    .record(
      z.record(
        z.object({
          xp: z.number(),
          attribute: z.enum(["str", "agi", "int", "vit", "cha"] as const).optional(),
          tier: z.enum(["gold", "silver", "bronze"] as const),
          amount: z.number(),
        }),
      ),
    )
    .optional(),
});

const VaultEnvelope = z.object({
  app: z.literal(VAULT_APP),
  version: z.number().int().min(1).max(99),
  exportedAt: z.string(),
  state: z.unknown(),
});

// ---------- Repair helpers ----------

function repairList<T>(items: unknown[], schema: z.ZodType<T>, label: string, repairs: string[]) {
  const out: T[] = [];
  items.forEach((item, idx) => {
    const r = schema.safeParse(item);
    if (r.success) {
      out.push(r.data);
    } else {
      const issues = r.error.issues
        .slice(0, 2)
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("; ");
      repairs.push(`${label}[${idx}] dropped (${issues})`);
    }
  });
  return out;
}

export interface VaultPreview {
  fileName: string;
  exportedAt: string;
  version: number;
  migrated: { from: number; to: number };
  repairs: string[];
  encrypted: boolean;
  incoming: AegisState;
  // diff
  diff: {
    questsAdded: number;
    questsReplaced: number;
    habitsAdded: number;
    habitsReplaced: number;
    goalsAdded: number;
    booksAdded: number;
    trophiesAdded: number;
    xpDelta: number;
    coinDelta: Record<CoinTier, number>;
    heroName: { current: string; incoming: string };
  };
}

// ---------- Public API ----------

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function fileStamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function download(text: string, filename: string) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportVault(state: AegisState, opts?: { password?: string }) {
  const payload: VaultFile = {
    app: VAULT_APP,
    version: VAULT_VERSION,
    exportedAt: new Date().toISOString(),
    state,
  };
  const plaintext = JSON.stringify(payload, null, 2);
  const stamp = fileStamp();
  if (opts?.password) {
    const env = await encryptJSON(plaintext, opts.password, VAULT_VERSION, VAULT_APP);
    download(JSON.stringify(env, null, 2), `aegis-vault-${stamp}.enc.json`);
  } else {
    download(plaintext, `aegis-vault-${stamp}.json`);
  }
}

export async function readVaultFile(
  file: File,
  currentState: AegisState,
  opts?: { password?: string },
): Promise<VaultPreview> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("File is not valid JSON.");
  }

  let encrypted = false;
  let body: unknown = parsed;

  if (isEncryptedEnvelope(parsed)) {
    encrypted = true;
    if ((parsed as EncryptedEnvelope).app !== VAULT_APP) {
      throw new Error("Encrypted file is not an AEGIS.OS vault.");
    }
    if (!opts?.password) {
      throw new Error("PASSWORD_REQUIRED");
    }
    let decrypted: string;
    try {
      decrypted = await decryptJSON(parsed as EncryptedEnvelope, opts.password);
    } catch {
      throw new Error("Wrong password or corrupted file.");
    }
    try {
      body = JSON.parse(decrypted);
    } catch {
      throw new Error("Decrypted payload is not valid JSON.");
    }
  }

  const env = VaultEnvelope.safeParse(body);
  if (!env.success) {
    const detail = env.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; ");
    throw new Error(`Not a valid AEGIS.OS vault — ${detail}`);
  }
  if (env.data.version > VAULT_VERSION) {
    throw new Error(
      `Vault version ${env.data.version} is newer than this app (${VAULT_VERSION}). Update the app first.`,
    );
  }

  // Run migration first to fill defaults & reshape
  const mig: MigrationResult = migrate(env.data.state, env.data.version);
  const stateValidation = StateSchema.safeParse(mig.state);
  if (!stateValidation.success) {
    const detail = stateValidation.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; ");
    throw new Error(`Vault state failed validation — ${detail}`);
  }

  const repairs = [...mig.repairs];
  const s = stateValidation.data as unknown as AegisState;

  delete (s as unknown as Record<string, unknown>).journal;
  // Per-item repair (drop malformed)
  s.quests = repairList(s.quests as unknown[], QuestSchema, "quests", repairs);
  s.habits = repairList(s.habits as unknown[], HabitSchema, "habits", repairs);
  s.goals = repairList(s.goals as unknown[], GoalSchema, "goals", repairs);
  s.shop = repairList(s.shop as unknown[], ShopSchema, "shop", repairs);
  s.library = repairList(s.library as unknown[], BookSchema, "library", repairs);
  s.training = repairList(s.training as unknown[], TrainingSchema, "training", repairs);
  s.trophies = repairList(s.trophies as unknown[], TrophySchema, "trophies", repairs);
  s.purchases = repairList(s.purchases as unknown[], PurchaseSchema, "purchases", repairs);
  delete (s as unknown as Record<string, unknown>).nutrition;

  // Diff
  const curById = <T extends { id: string }>(arr: T[]) => new Map(arr.map((x) => [x.id, x]));
  const cq = curById(currentState.quests);
  const ch = curById(currentState.habits);
  const cg = curById(currentState.goals);
  const cb = curById(currentState.library);
  const ct = curById(currentState.trophies);

  let questsAdded = 0,
    questsReplaced = 0,
    habitsAdded = 0,
    habitsReplaced = 0,
    goalsAdded = 0,
    booksAdded = 0,
    trophiesAdded = 0;

  s.quests.forEach((q) => (cq.has(q.id) ? questsReplaced++ : questsAdded++));
  s.habits.forEach((h) => (ch.has(h.id) ? habitsReplaced++ : habitsAdded++));
  s.goals.forEach((g) => (cg.has(g.id) ? null : goalsAdded++));
  s.library.forEach((b) => (cb.has(b.id) ? null : booksAdded++));
  s.trophies.forEach((t) => (ct.has(t.id) ? null : trophiesAdded++));

  const sumXp = (st: AegisState) =>
    st.hero.xp.str + st.hero.xp.agi + st.hero.xp.int + st.hero.xp.vit + st.hero.xp.cha;

  return {
    fileName: file.name,
    exportedAt: env.data.exportedAt,
    version: env.data.version,
    migrated: { from: mig.fromVersion, to: mig.toVersion },
    repairs,
    encrypted,
    incoming: s,
    diff: {
      questsAdded,
      questsReplaced,
      habitsAdded,
      habitsReplaced,
      goalsAdded,
      booksAdded,
      trophiesAdded,
      xpDelta: sumXp(s) - sumXp(currentState),
      coinDelta: {
        gold: (s.coins.gold ?? 0) - currentState.coins.gold,
        silver: (s.coins.silver ?? 0) - currentState.coins.silver,
        bronze: (s.coins.bronze ?? 0) - currentState.coins.bronze,
      },
      heroName: { current: currentState.hero.name, incoming: s.hero.name },
    },
  };
}

export function applyVault(preview: VaultPreview, mode: "replace" | "merge") {
  if (mode === "replace") aegis.replaceState(preview.incoming);
  else aegis.mergeState(preview.incoming);
}
