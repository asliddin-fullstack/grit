# AEGIS.OS

A gamified life-management RPG. Track habits, quests and focus sessions, earn XP and gold,
climb the ranks and level up your real-world hero.

- **Frontend:** React 19, TanStack Start / Router, Tailwind CSS 4
- **Backend:** Supabase (Auth with Google + email magic link, Postgres with RLS, Storage)
- **Hosting:** Cloudflare Workers (built with Vite + Nitro, `cloudflare-module` preset)

Progress is stored locally and synced to your Supabase account (`hero_state` table) so it follows
you across devices. You can export / import an (optionally encrypted) vault from Settings.

## Local development

Requirements: Node.js 22+ and npm.

```sh
npm install
cp .env.example .env   # fill in your Supabase URL + publishable key
npm run dev            # http://localhost:8080
```

### Environment variables

| Name                            | Where                       | Notes                                   |
| ------------------------------- | --------------------------- | --------------------------------------- |
| `VITE_SUPABASE_URL`             | `.env` (build time, public) | `https://<project-ref>.supabase.co`     |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env` (build time, public) | `sb_publishable_…` (or legacy anon key) |

Both are inlined into the bundle by Vite, so they must be present when you run `dev`, `build`
or `deploy`. No server-side secrets are needed.

## Scripts

| Script              | What it does                                                 |
| ------------------- | ------------------------------------------------------------ |
| `npm run dev`       | Vite dev server on port 8080                                 |
| `npm run build`     | Production build to `.output/` (Cloudflare Worker + assets)  |
| `npm run preview`   | Preview the production build                                 |
| `npm run deploy`    | Build, then `wrangler deploy` to Cloudflare Workers          |
| `npm run db:push`   | Apply `supabase/migrations/*` to the linked Supabase project |
| `npm run typecheck` | `tsc --noEmit`                                               |
| `npm run lint`      | ESLint                                                       |
| `npm test`          | Unit tests (Vitest)                                          |
| `npm run test:e2e`  | End-to-end tests (Playwright)                                |

## Project layout

- `src/routes/` — file-based routes (`/auth` is public, everything under `_authenticated/` requires sign-in)
- `src/lib/aegis/` — game state, economy, scheduler, backup/vault
- `src/integrations/supabase/` — Supabase client and generated database types
- `supabase/migrations/` — database schema, RPCs and storage policies
- `wrangler.jsonc` — Cloudflare Worker name / compatibility settings

## Deploy

See **[docs/DEPLOY.md](docs/DEPLOY.md)** for the full step-by-step guide (Supabase project,
Google OAuth, Cloudflare Workers, custom domain, data migration).
