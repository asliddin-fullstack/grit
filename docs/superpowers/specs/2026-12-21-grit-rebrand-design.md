# Grit rebrand: design

## Intent
Move the app off its Lovable/Dota identity ("AEGIS.OS") to its own brand, **Grit**, and drop
the manual backup feature, which auto sync makes redundant.

## Goals
- "Grit" everywhere a user sees the name: page titles, sign-in screen, side rail, FAQ,
  manifest, README, deploy guide, favicon and manifest icons.
- Rank names: Rookie, Apprentice, Adept, Veteran, Expert, Master, Grandmaster, Legend
  (same level ranges as today).
- Page names: "Secret Shop" becomes Shop, "Match Timer" becomes Focus Timer, and
  "Hero Dashboard" becomes Dashboard.
- Remove Settings → Data (DataVault export/import, plain and encrypted), `backup.ts`, and
  the two vault e2e tests.
- Remove the Lovable note from `docs/DEPLOY.md`.

## Non-goals
- Renaming internal code names (`aegis/` folders, `useAegis`, `dota-*` Tailwind tokens).
  Users never see them, and renaming them is churn.
- Any change to sync, the database schema or game rules.

## Anti-goals
- Losing anyone's unsynced offline changes. The localStorage cache key changes from
  `aegis.os.v2.<uid>` to `grit.v1.<uid>`, and the old keys (`aegis.os.v2.<uid>`,
  `aegis.os.v1`, `aegis.os.v2`) are still read as a fallback, so nothing is lost.

## Approaches
1. **Rename only visible strings, plus migrate the cache key (picked).** This is small and
   safe, and it gives users the whole visible effect.
2. Rename everything, including internal names. This touches about 400 lines for no
   change a user can see.
3. Keep the old cache key. That's the simplest, but the old brand would stay in users' browsers.

## Medals
The new medals are AI-painted heraldic shields with a blank ribbon, made from one Legend
master so they look like a set. The app draws the rank name on the ribbon as text. Until
the final PNGs arrive, the current medal images stay in place, and the rank-name overlay
ships when the art does.

## Left to the builder
The icon artwork for the favicon and manifest icons, and exact wording on the sign-in screen.
