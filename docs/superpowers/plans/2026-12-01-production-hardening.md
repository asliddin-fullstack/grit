# Production Hardening & Self-Hosting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the reward exploits, data-loss risks and UI defects found in review, remove the Lovable dependency, and make the app deployable to Cloudflare Workers on the owner's own Supabase project and domain.

**Architecture:** Keep the single-store design (`src/lib/aegis/store.ts`, one JSONB row per user in `hero_state`) but make it safe: refundable ledger entries for rewards, optimistic-concurrency saves, local cache. Auth moves to plain `supabase.auth.signInWithOAuth`. Build moves from `@lovable.dev/vite-tanstack-config` to an explicit Vite config with TanStack Start + Nitro (cloudflare-module preset).

**Tech Stack:** React 19, TanStack Start/Router, Supabase JS v2, Vite 7, Nitro, Tailwind 4, Vitest 3 (jsdom), Playwright.

**Spec:** Review findings in the conversation of 2026-12-01 (sections 1-5), summarized per task below.

## Global Constraints

- Package manager is npm (`package-lock.json`); `bun.lock` was removed. Do not add new runtime deps unless the task says so.
- Run `npx tsc --noEmit`, `npx eslint .` (0 errors) and `npx vitest run` before every commit.
- Unit tests live in `src/**/__tests__/*.test.ts(x)`; jsdom env; Supabase env is stubbed in `vitest.config.ts`.
- No "Dota" wording in user-visible copy. Keep rank names and medal art (original artwork).
- Never commit `.env`. Public config lives in `.env.example`.
- Persisted state shape changes must be backward compatible: old blobs in `hero_state.state` must still load through `ensureShape`/`migrate`.

## Review Focus

- Toggling a habit on/off repeatedly must leave XP and every coin tier exactly where they started (including across a level boundary and after the reward was edited).
- Two tabs/devices saving: a stale tab must never silently overwrite newer cloud data.
- Closing the tab within 1s of a change must not lose it.
- Users in UTC+N checking in at 00:30 on the 1st must have the activity counted in the new month.
- Sign-in on the production domain must redirect back to that domain, not localhost.

---

### Task 1: Reward economy integrity (store.ts, trophies.ts)

**Files:** Modify `src/lib/aegis/store.ts`, `src/lib/aegis/types.ts`, `src/lib/aegis/trophies.ts`, `src/components/aegis/BookEditDialog.tsx`, reward display in `src/routes/_authenticated/habits.tsx`, `src/components/aegis/QuestCard.tsx`, `AddHabitDialog.tsx`, `AddQuestDialog.tsx`. Create `src/lib/aegis/rewards.ts`. Tests `src/lib/aegis/__tests__/economy.test.ts`.

**Interfaces — Produces:**
- `rewards.ts`: `habitReward(h: Habit): CoinReward` and `questReward(q: Quest): CoinReward` — single source for display AND payout (amount 0 means 0; missing coinReward falls back to bronze×1 for habits, `{tier:q.tier, amount:1}` for quests).
- `AegisState.levelRewardedUpTo?: number` — highest level for which +1 gold was paid.
- `AegisState.habitAwards?: Record<string /*date*/, Record<string /*habitId*/, { xp: number; tier: CoinTier; amount: number }>>` — what was actually paid per check; uncheck refunds exactly this (fallback to current habit values for legacy checks).
- `recomputeStreak(habitLogs, habitId, today: string): { streak: number; lastCheckedDate?: string }` exported from store.ts.

- [ ] Tests (fail first): toggle on/off ×3 across a level boundary → XP, gold, silver, bronze unchanged and no extra level-up gold; check→spend→uncheck → bronze goes negative-safe: uncheck is refused (returns `{ok:false}`) when the balance cannot cover the refund; edit reward after check then uncheck → refunds original; backfilling yesterday then checking today → streak 2; unchecking yesterday → streak recomputed; perfect-week trophy requires 7 consecutive calendar days each with all habits checked; empty `{}` day logs are deleted on uncheck; `logPages` cannot re-award pages already rewarded (track `pagesRewarded` high-water mark on Book) and BookEditDialog's pagesRead edit no longer re-enables payouts.
- [ ] Implement; `toggleHabit` returns `{ ok: boolean; reason?: string }`; UI shows a toast on refusal.
- [ ] Run tests, typecheck, lint; commit `fix(economy): make rewards refundable and non-farmable`.

### Task 2: UI correctness, accessibility, dead code

**Files:** `SettingsDialog.tsx` (except sign-out/delete-account section), `quests.tsx` (filter), `DeadlinePicker.tsx`, `lib/aegis/deadline.ts`, `timer.tsx`, `library.tsx`, `AddBookDialog.tsx`, `GoalsPanel.tsx`, `GoalEditDialog.tsx`, `LevelUpOverlay.tsx`, `SideRail.tsx`, `hooks/use-shortcuts.ts`, `FaqSection.tsx`, `routes/_authenticated/index.tsx`, `HabitHeatmap.tsx`, `DataVault.tsx`, `CommandPalette.tsx`, `shop.tsx`, unused `src/components/ui/*`. Create `src/lib/url.ts` (`isSafeUrl`), `src/lib/num.ts` (`clampInt(v: unknown, min: number, max: number, fallback: number): number`), `src/components/aegis/Modal.tsx` (shared accessible modal: `role="dialog"`, `aria-modal`, Escape closes, focus trap, restores focus), `src/components/aegis/ConfirmDelete.tsx`. Tests `src/lib/__tests__/ui-utils.test.ts`.

- [ ] Tests: `addDeadline` month overflow (Jan 31 + 1 month → Feb 28/29); `clampInt` (NaN, decimals, negatives, huge); `isSafeUrl` (javascript:, data:, http, https); best-streak across DST (`Math.round(diff/864e5)===1`).
- [ ] Fix: Settings re-reads hero on open; quest tag filter drops tags that no longer exist; DeadlinePicker starts at 0 when value empty; all numeric inputs go through `clampInt`; goal target ≥ 1; LevelUpOverlay/SideRail keep a queue and honor listener cleanup; `use-shortcuts` keeps map in a ref; FAQ says "B"; dashboard shows total open-quest count and lowest-`order` quests; heatmap cells depend on `useTodayKey()` and have `aria-label`; habit row uses `<button>`; custom modals use `Modal`; delete actions use `ConfirmDelete`; add dnd-kit `KeyboardSensor`; remove dead code (SideRail settings, StubPage export, unused helpers, DataVault `compact`/`pendingFile`, "lives in this browser" copy) and unused `components/ui` files.
- [ ] Commit `fix(ui): correctness, a11y and dead-code cleanup`.

### Task 3: Leave Lovable — own Supabase + Cloudflare deploy

**Files:** `vite.config.ts`, `package.json`, `src/integrations/**`, `src/routes/auth.tsx`, `src/routes/__root.tsx` (meta + error reporting only), `src/start.ts`, `src/lib/lovable-error-reporting.ts` (delete), `public/manifest.webmanifest`, `supabase/config.toml`, `supabase/migrations/*`, `drizzle/**` + `drizzle.config.ts` (remove), `wrangler.jsonc`, `README.md`, `AGENTS.md`, `.env.example`, `docs/DEPLOY.md`.

- [ ] Replace `@lovable.dev/vite-tanstack-config` with explicit plugins: `tanstackStart({ server: { entry: "server" } })`, `nitro({ preset: "cloudflare-module" })` (build only), `viteReact()`, `tailwindcss()`, `tsConfigPaths()`. `npm run build` must produce `.output/` deployable with `npx wrangler deploy`.
- [ ] Remove `@lovable.dev/*` deps, `previewAuthStorage.ts`, `lovable/index.ts`, `cron-auth.ts` (unused), `client.server.ts`/`auth-middleware.ts` if unused. Supabase client uses default localStorage, `detectSessionInUrl: true`, `flowType: "pkce"`.
- [ ] `auth.tsx`: `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin + "/" } })`; plus email magic-link fallback (`signInWithOtp`).
- [ ] `supabase/migrations/20261201000000_init.sql`: `hero_state` with `user_id uuid primary key references auth.users(id) on delete cascade`, `version bigint not null default 0`, RLS policies as before, `check (pg_column_size(state) < 5_000_000)`; RPC `save_hero_state(p_state jsonb, p_expected_version bigint) returns bigint` (security invoker; updates only when version matches, returns new version or raises `'version_conflict'`); RPC `delete_my_account()` (security definer, deletes `auth.users` row for `auth.uid()`); storage bucket `images` (public read, owner write under `<uid>/`). Update `types.ts` accordingly.
- [ ] Remove "Dota 2" copy; README + `docs/DEPLOY.md` with exact owner steps (Supabase project, Google OAuth, Cloudflare, domain).
- [ ] Build + typecheck + lint + tests; commit `feat(deploy): self-hosted Supabase + Cloudflare Workers`.

### Task 4 (after 1-3 merged): Cloud sync robustness & account deletion

**Files:** `src/lib/aegis/store.ts` (sync section → extract `src/lib/aegis/cloud.ts`), `snapshots.ts`, `scheduler.ts`, `SettingsDialog.tsx` (account section), `routes/_authenticated/route.tsx`. Tests `src/lib/aegis/__tests__/cloud.test.ts`, `snapshots.test.ts`.

- [ ] Saves call `save_hero_state` with the last known version; on `version_conflict` reload remote state, show toast "Updated from another device", never overwrite. Save state exposed via `useSyncStatus(): "saved" | "saving" | "offline" | "error"` and shown in SideRail.
- [ ] Mirror state to localStorage key `aegis.os.v2.<uid>`; on load failure fall back to the cache and show offline badge; retry with backoff; flush on `pagehide`/`visibilitychange=hidden` (`keepalive`).
- [ ] Avatar/cover uploads go to Storage bucket `images`; state stores URL. Legacy data URLs keep working.
- [ ] Local-time month/year keys (no `toISOString().slice`); weekly/monthly snapshots back-filled on next open instead of only at 23:59.
- [ ] Auto-backup becomes a reminder toast with a "Download" action instead of a forced download.
- [ ] Settings → Account: "Delete account" (typed confirmation) calls `delete_my_account`, signs out.
- [ ] Commit `feat(sync): conflict-safe saves, offline cache, account deletion`.

### Task 5: End-to-end feature tests + final review

**Files:** `playwright.config.ts`, `e2e/fixtures/mock-supabase.ts`, `e2e/*.spec.ts`.

- [ ] Mock Supabase over `page.route` (auth `/auth/v1/user`, `/auth/v1/token`, REST `hero_state`, RPCs, storage) and seed a session in localStorage; run against `vite dev`.
- [ ] Specs cover: auth redirect + sign-out; habits add/check/uncheck/edit/delete/reorder + heatmap; quests add/complete/filter/delete; goals; library add/log pages/finish; timer start/stop/manual log; shop buy/exchange; trophies unlock; settings theme/font/profile; data vault export/import (plain + encrypted); version-conflict toast; offline fallback.
- [ ] All green; commit `test(e2e): feature coverage`. Then whole-branch review.
