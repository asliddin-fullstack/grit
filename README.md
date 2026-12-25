<div align="center">

# Grit

**Build habits that stick.** A habit tracker that plays like an RPG: every habit you keep,
quest you finish and page you read levels up a real-world hero.

[![CI](https://github.com/asliddin-fullstack/grit/actions/workflows/ci.yml/badge.svg)](https://github.com/asliddin-fullstack/grit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-c2a676.svg)](LICENSE)
[![Live](https://img.shields.io/badge/live-grit.uz-0b0e11.svg)](https://grit.uz)

**[Try it at grit.uz →](https://grit.uz)**

![Grit dashboard](docs/screenshots/dashboard.png)

</div>

## What it does

- **Habits** with streaks, a weekly strip and a year-long consistency heatmap.
- **Quests** (one-off tasks) with deadlines, plus long-term goals.
- **A hero with five attributes** (Strength, Agility, Intellect, Vitality, Charisma). Every
  habit and quest trains one. The dashboard shows them as an interactive 3D hologram: each
  attribute is a satellite orbiting a core, a higher level means a wider orbit, and you can
  drag it to turn and tilt it. New XP and level-ups play out live on it.
- **Ranks, levels and 60+ trophies** that unlock automatically.
- **A coin economy**: earn bronze, silver and gold, exchange them, and spend them in a shop of
  rewards you define yourself ("Movie night: 3 silver").
- **Library** for tracking books page by page, and a **focus timer**.
- **Connected apps**: link [Lyfta](https://lyfta.app) with your API key, and finished workouts
  turn into Strength XP automatically (synced every few minutes and whenever you come back).
- **Daily reminders** as push notifications, even when the app is closed. It **installs** like
  an app on phones and desktops (PWA).
- **English, Russian and Uzbek**, plus 8 themes (5 dark, 3 light) and 4 font pairings.
- **Sync across devices**, working offline, with Google or email sign-in.

<table>
  <tr>
    <td width="70%"><img src="docs/screenshots/habits.png" alt="Habits page with streaks and heatmap"></td>
    <td width="30%"><img src="docs/screenshots/phone-dashboard.png" alt="Dashboard on a phone"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/shop.png" alt="Reward shop and purchase history"></td>
  </tr>
</table>

## Tech stack

| Layer    | Choice                                                                         |
| -------- | ------------------------------------------------------------------------------ |
| Frontend | React 19, TypeScript (strict), TanStack Start + Router, Tailwind CSS 4         |
| UI       | Radix primitives (dialogs, selects), dnd-kit (drag to reorder), sonner         |
| 3D       | three.js with bloom, loaded on demand so the first page stays light            |
| Backend  | Supabase: Postgres with row-level security, Auth (Google, magic link), Storage |
| Hosting  | Cloudflare Workers (SSR at the edge, built with Vite + Nitro), cron trigger    |
| Testing  | Vitest (unit), Playwright (end-to-end against a mocked Supabase)               |
| Tooling  | ESLint, Prettier, GitHub Actions CI                                            |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React UI] --> Store[Game store<br/>pure reducers]
    Store --> Cache[(localStorage<br/>offline cache)]
    Store --> Sync[Cloud sync]
    SW[Service worker] -.shows.-> Notif[Notifications]
  end
  subgraph Cloudflare[Cloudflare Worker]
    SSR[SSR + static assets]
    Cron[Cron every 10 min]
  end
  subgraph Supabase
    Auth[Auth]
    DB[(Postgres + RLS<br/>hero_state, push_subscriptions)]
  end
  UI -- pages --> SSR
  Sync -- "save_hero_state(state, version)" --> DB
  Cron -- "claim_due_push_reminders(secret)" --> DB
  Cron -- Web Push --> SW
  UI --> Auth
```

### Design decisions

- **Offline-first sync with optimistic concurrency.** The whole hero lives in one JSON row per
  user. Saves go through a compare-and-swap RPC (`save_hero_state(state, expected_version)`);
  a trigger bumps the version, so two devices can never silently overwrite each other. Edits
  are cached locally first and retried with backoff when offline. On a real conflict the newer
  server copy wins, and the user is told. The trade-offs are written up in
  [`src/lib/grit/cloud.ts`](src/lib/grit/cloud.ts).
- **The database enforces security, not the client.** Row-level security limits every row to
  its owner, and user IDs come from `auth.uid()`, never from request parameters. The reminder
  job runs without a service-role key. It calls a `SECURITY DEFINER` function guarded by a
  shared secret, which can only read reminder times, never anyone's progress.
- **Game logic is pure and unit-tested.** XP curves, coin exchange, daily and weekly
  rollovers, streaks and trophies are plain functions in [`src/lib/grit/`](src/lib/grit).
  React only renders them.
- **Reminders are sent once a day per device.** The cron claims due reminders and marks them
  sent in a single `UPDATE … RETURNING`. Overlapping runs can't double-send, and it respects
  each device's time zone. Subscriptions the push service reports gone (404/410) are removed.
- **Type-safe translations.** English is the source dictionary. If Russian or Uzbek misses a
  key, the typecheck fails. Plurals use `Intl.PluralRules`, and no machine translation runs at
  runtime.
- **Accessibility.** The app works by keyboard, dialogs are labelled, and charts have
  screen-reader labels and hover/focus tooltips. The 3D hologram honours "reduce motion" and
  falls back to a flat chart where WebGL is missing.
- **Third-party keys stay private.** The Lyfta key is stored in the user's own row (protected
  by RLS) and is only forwarded, by a server function, to the fixed Lyfta host. Nothing is
  kept on the server.
- **The hologram is cheap to run.** It renders at about 30 fps, pauses when it's scrolled off
  screen, and three.js ships as a separate chunk that only the dashboard loads.

## Testing

```sh
npm test            # unit tests: economy, leveling, rollovers, sync edge cases, i18n
npm run test:e2e    # Playwright: real browser, mocked Supabase backend
```

The end-to-end suite starts the real app against an in-process fake of the Supabase REST and
Auth APIs ([`e2e/fixtures/mock-supabase.ts`](e2e/fixtures/mock-supabase.ts)). That lets it
check what was _saved to the server_, not just what's on screen. It covers sign-in, habits,
quests, shop purchases, coin exchange, offline recovery, version conflicts, translations and
phone layouts. CI runs typecheck, lint, unit tests, build and the e2e suite on every push.

## Getting started

Requirements: Node.js 22+ and npm.

```sh
git clone https://github.com/asliddin-fullstack/grit.git
cd grit
npm install
cp .env.example .env   # add your Supabase URL and publishable key
npm run dev            # http://localhost:8080
```

Apply the database schema with `npm run db:push` (Supabase CLI, linked project), or by running
the files in [`supabase/migrations/`](supabase/migrations) in order.

| Script              | What it does                                                |
| ------------------- | ----------------------------------------------------------- |
| `npm run dev`       | Dev server on port 8080                                     |
| `npm run build`     | Production build to `.output/` (Cloudflare Worker + assets) |
| `npm run deploy`    | Build and deploy with Wrangler                              |
| `npm run typecheck` | TypeScript, app and e2e                                     |
| `npm run lint`      | ESLint + Prettier                                           |
| `npm test`          | Unit tests                                                  |
| `npm run test:e2e`  | End-to-end tests                                            |

Deployment (Supabase, Google OAuth, Cloudflare, custom domain, push keys) is documented step by
step in **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Project layout

```
src/
  routes/               file-based routes; everything under _authenticated/ needs sign-in
  components/grit/     app components (dialogs, rail, charts, cards, 3D attribute HUD)
  lib/grit/            game state, economy, rollovers, trophies, cloud sync
  lib/i18n/             typed en / ru / uz dictionaries
  lib/integrations/     connected apps (Lyfta) and their background sync
  lib/push.ts           reminder subscription on the device
  push-cron.ts          Worker cron: sends due reminders
supabase/migrations/    schema, RLS policies, RPCs
e2e/                    Playwright specs and the mocked Supabase backend
public/sw.js            service worker (notifications)
```

## License

[MIT](LICENSE)
