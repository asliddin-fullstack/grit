# Languages, Tour and UI/UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Real English/Russian/Uzbek UI with instant switching, a skippable beginner tour that replaces the FAQ, and six UI/UX improvements.

**Architecture:** A typed dictionary lives in `src/lib/i18n/`. `en.ts` defines the `Messages` shape, and `ru.ts` and `uz.ts` must satisfy it. A `useT()` hook reads the language from the store (or from `grit.lang` before sign-in). Lib code that builds text (trophies, ranks, toasts) returns keys or takes a `t` function. The tour is a `Modal` stepper driven by `settings.tourSeen`.

**Tech Stack:** React 19, TanStack Router, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-21-languages-tour-ux-design.md`

## Global Constraints

- Languages: `en` (default), `ru`, `uz` (Latin script). Any other stored code means `en`.
- User-entered text is never translated.
- No new runtime dependencies.
- Before each commit, run `npm run typecheck`, `npm run lint` (0 errors), `npm test` and `npm run build`. Run `npx playwright test` at the end of each task.
- e2e tests run in English. Existing selectors keep working because English strings don't change, except where this plan changes them.
- Commit messages are short and plain.

## Review Focus

1. Saved state has `language: "es"` (from the old picker). The UI must render in English without crashing (Task 1 test).
2. A user switches to RU, then signs out. The sign-in page must stay in RU (Task 1 e2e).
3. An existing hero with habits never sees the tour, but a brand-new hero does (Task 3 e2e).
4. Undo after checking a habit must restore XP, coins and the streak exactly (Task 2 unit test on `toggleHabit` twice).
5. The Russian plurals 1/2/5/21 must give the correct forms (Task 1 unit test).

---

### Task 1: i18n core + language picker

**Files:**
- Create: `src/lib/i18n/{index.ts,en.ts,ru.ts,uz.ts}` and `src/lib/i18n/__tests__/i18n.test.ts`
- Rewrite: `src/components/aegis/LanguageSection.tsx`
- Modify: `__root.tsx` (drop `initLanguage`, set `<html lang>`) and `auth.tsx` (EN · RU · UZ switch)

**Interfaces:**
- `type Lang = "en" | "ru" | "uz"`
- `normalizeLang(x: unknown): Lang`
- `translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string`
- `useT(): { t, lang, setLang }`
- `plural(lang, n, forms)`

**Tests (unit):**
- `normalizeLang("es") === "en"` and `normalizeLang("uz") === "uz"`.
- `translate("ru", key, { n: 1 | 2 | 5 | 21 })` picks one / few / many / one.
- A missing var is left as `{name}`.

**Test (e2e):**
- Switch to Русский in Settings and see the nav label "ПРИВЫЧКИ" without a reload.

**Commit:** `Add en/ru/uz languages without Google`

### Task 2: UI/UX pass

**Files:**
- `SideRail.tsx` (bottom bar)
- `index.tsx` (Today block)
- New `RowMenu.tsx` (⋯ menu), used by `habits.tsx` and `QuestCard.tsx`
- `trophies.tsx`
- `styles.css` / grey tokens
- `habits.tsx` (pop animation, Undo toast)

**Tests:**
- The e2e tests that click "Edit habit" / "Delete habit" / "Edit quest" now open the ⋯ menu first.
- New e2e: "check habit → Undo restores unchecked".
- New e2e: the phone bottom bar navigates to Habits.

**Commit:** `Phone bottom bar, today first, card menus, undo`

### Task 3: Beginner tour, FAQ removed

**Files:**
- Create: `src/components/aegis/BeginnerTour.tsx`
- Delete: `FaqSection.tsx`
- Modify: `SettingsDialog.tsx`, `types.ts` (`tourSeen?: boolean`), `store.ts` (`ensureShape`: existing heroes with content get `tourSeen: true`), `_authenticated` layout (mount the tour)

**Tests (e2e):**
- A new hero sees the tour, and Skip closes it for good (it stays closed after a reload).
- The seeded hero with habits never sees it.
- Settings → "Show the tour again" opens it.

**Commit:** `Beginner tour instead of FAQ`

### Task 4: Translate every screen

**Files:** every component and route under `_authenticated`, plus `trophies.ts`, `leveling.ts` (rank names) and the toasts in `store.ts`. Keys are grouped by screen (`nav.*`, `habits.*`, `quests.*`, …).

**Test (e2e):** in RU, each page renders with no English nav or page headings left (a spot-check list).

**Commit:** `Translate the app to Russian and Uzbek`
