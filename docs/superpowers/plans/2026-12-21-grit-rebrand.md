# Grit Rebrand Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the app from AEGIS.OS to Grit, rename the ranks and the Dota-style page names, and remove the manual backup feature.

**Architecture:** Change only the strings users can see. Internal names (`src/**/aegis/`, `useAegis`, `dota-*` tokens) stay; the worker and package were renamed to `grit` before the first deploy. The per-user offline cache moves to a new key, and the old key is read as a fallback.

**Tech Stack:** React 19, TanStack Start, Vitest, Playwright, Supabase.

**Spec:** `docs/superpowers/specs/2026-12-21-grit-rebrand-design.md`

## Global Constraints

- Brand: `Grit`. Tagline (replaces "Hero Management System"): `Build habits that stick`.
- Ranks, in order and with today's level ranges: Rookie 1–10, Apprentice 11–20, Adept 21–30, Veteran 31–40, Expert 41–50, Master 51–60, Grandmaster 61–70, Legend 71–100.
- Page names: Shop (was Secret Shop), Focus Timer (was Match Timer), Dashboard (was Hero Dashboard).
- New cache key: `grit.v1.<uid>`. The old `aegis.os.v2.<uid>` is still read, and it's removed after the first write under the new key.
- Before each commit, run `npm run typecheck`, `npm run lint` (0 errors), `npm test` and `npm run build`. Run `npx playwright test` at the end.
- Commit messages are short and plain.

## Review Focus

1. A user with unsynced changes under `aegis.os.v2.<uid>` opens the new build. The changes must load, and then sync (Task 2 test).
2. A user has both the old and new keys. The new key wins (Task 2 test).
3. Old saved state still has `settings.backup`. It must load without errors (Task 4 test).
4. The "Delete account" and "clear data" paths remove both the old and new cache keys (Task 2 test).
5. A user whose level is above 100 still gets Legend (Task 3 test).

---

### Task 1: Visible name → Grit

**Files:**
- Modify: `src/routes/__root.tsx` (titles at lines 73/79/80; console tag at line 47 becomes `[Grit]`)
- Modify: `src/routes/auth.tsx` (lines 42–47 and 108)
- Modify: the route `head()` titles in `src/routes/_authenticated/{habits,index,library,quests,shop,timer,trophies}.tsx`, to `"<Page> — Grit"` with the new page names
- Modify: `src/components/aegis/SideRail.tsx` (lines 16–17, 89, 91, 137 and 212), `CommandPalette.tsx:11-12`, `FaqSection.tsx` (line 11 question becomes "What is Grit?", plus the Secret Shop mentions at 16 and 56)
- Modify: `public/manifest.webmanifest` (name `Grit — Build habits that stick`, short_name `Grit`), `README.md:1`, `docs/DEPLOY.md` (lines 1, 3 and 57)
- Replace: `public/favicon.ico`, `public/manifest-icon-192.png` and `public/manifest-icon-512.png` with a new "G" mark (dark field, gold letter). Draw it as SVG, rasterize it with Playwright's chromium, and pack the 32px PNG into the ICO.
- Test: `e2e/smoke.spec.ts`

- [ ] Step 1: Add `await expect(page).toHaveTitle(/— Grit$/)` to the smoke test, and run it. It should FAIL.
- [ ] Step 2: Make the string and icon changes.
- [ ] Step 3: Run `grep -rn "AEGIS" src public README.md docs/DEPLOY.md`. It should return nothing. Then run the smoke test. It should PASS.
- [ ] Step 4: Commit "Rename the app to Grit".

### Task 2: Cache key migration

**Files:**
- Modify: `src/lib/aegis/cloud.ts`
- Modify: `e2e/fixtures/env.ts:9` (to `grit.v1.${uid}`)
- Test: `src/lib/aegis/__tests__/cloud.test.ts`

**Interfaces:**
- Produces: `cacheKey(uid) => "grit.v1." + uid` and `oldCacheKey(uid) => "aegis.os.v2." + uid`, both exported from `cloud.ts`. `LEGACY_KEYS` doesn't change.

- [ ] Step 1: Write the tests. Update the existing tests that hard-code `aegis.os.v2.<uid>` to use `cacheKey(uid)`, and add these:
  - `reads the old cache key when the new one is missing`: seed `aegis.os.v2.u-mig` with a dirty entry, connect, and expect the state to load and to be pushed.
  - `prefers the new cache key over the old one`.
  - `moves the cache to the new key on write`: after a save, `grit.v1.u-mig` is set and `aegis.os.v2.u-mig` is null.
  - `clearing removes both cache keys`.
- [ ] Step 2: Run `npm test -- cloud`. The new tests should FAIL.
- [ ] Step 3: In `readCache`, use `getItem(cacheKey) ?? getItem(oldCacheKey)`. In `writeCache`, add `removeKey(oldCacheKey)` after the write. On both delete paths (lines about 620 and 737), also remove `oldCacheKey`. Update the comment at line 10.
- [ ] Step 4: Run `npm test`. It should PASS.
- [ ] Step 5: Commit "Move offline cache to a grit key".

### Task 3: New rank names

**Files:**
- Modify: `src/lib/aegis/leveling.ts:69-76` (names only; the medal imports stay until the art lands)
- Modify: `e2e/smoke.spec.ts:8` (`Level 1 • Rookie`)
- Test: `src/lib/aegis/__tests__/smoke.test.ts`

- [ ] Step 1: Add the test `rank names follow the Grit ladder`. Expect `rankForLevel(1).name === "Rookie"`, `rankForLevel(61).name === "Grandmaster"`, `rankForLevel(100).name === "Legend"`, and `rankForLevel(150).name === "Legend"`.
- [ ] Step 2: Run the test. It should FAIL.
- [ ] Step 3: Rename the ranks. Make `rankForLevel` fall back to the last rank, not the first, when the level is above the top range (fallback stays `RANKS[0]` for levels below 1).
- [ ] Step 4: Run `npm test`. It should PASS.
- [ ] Step 5: Commit "Rename ranks".

### Task 4: Remove the backup feature

**Files:**
- Delete: `src/components/aegis/DataVault.tsx`, `src/lib/aegis/backup.ts`
- Modify: `src/components/aegis/SettingsDialog.tsx`. Remove the `"data"` tab (lines 9, 40, 134, 144 and 328), and change the delete warning at line 401 to drop the Data Vault sentence.
- Modify: `src/lib/aegis/scheduler.ts`. Remove `backupTick`, `dueNow`, `lastSchedule` and the store subscription. `tick()` calls only `snapshotTick()`.
- Modify: `src/lib/aegis/types.ts`. Remove `BackupSchedule`, `Settings.backup` and `DEFAULT_SETTINGS.backup`.
- Modify: `src/lib/aegis/store.ts`. Remove `setBackupRan`, the backup branch of `setSettings` (lines about 318–348), and the merge at line 169. Drop a stale `settings.backup` from loaded state.
- Modify: `src/components/aegis/FaqSection.tsx:69` ("Everything is saved to your account automatically and follows you across devices.")
- Modify: `e2e/settings.spec.ts` (delete both vault tests at line 49), `src/lib/aegis/__tests__/snapshots.test.ts` (delete the `../backup` mock and the "auto-backup reminder" describe)
- Modify: `docs/DEPLOY.md` (delete section 7, the Lovable migration)

- [ ] Step 1: Add the test `loads old state that still has settings.backup` to `snapshots.test.ts` or `smoke.test.ts`. Seed state with `settings.backup = { schedule: "daily", encrypt: false }`, then expect the load to succeed and `"backup" in settings` to be false.
- [ ] Step 2: Run it. It should FAIL.
- [ ] Step 3: Make the removals.
- [ ] Step 4: Run `grep -rn "backup\|DataVault\|Vault" src e2e`. It should leave no references. Then run the full checks and `npx playwright test`. All should PASS.
- [ ] Step 5: Commit "Remove manual backups".

### Task 5 (when the art is ready): Medals

- Replace `src/assets/ranks/*.png` with 8 trimmed, transparent PNGs named after the new ranks (`rookie.png` … `legend.png`, about 512px wide). Update the imports in `leveling.ts`.
- In `RankMedal.tsx` and `LevelUpOverlay.tsx`, overlay `rank.name` on the ribbon: absolutely positioned at `top: 71.6%`, centered, in the display font, bold, color `#3b2408`, sized with the medal width (`container-type: inline-size; font-size: 9cqw`).
- Commit "New rank medals".
