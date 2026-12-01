# Agent notes

- Package manager: **npm** (no bun/pnpm/yarn). Use `npm install` so `package-lock.json` stays in sync.
- Before committing, run and keep green:
  - `npm run typecheck` (tsc --noEmit)
  - `npm run lint` (eslint, 0 errors)
  - `npm test` (vitest)
  - `npm run build` (Vite + Nitro → Cloudflare Workers bundle in `.output/`)
- Backend is a self-hosted Supabase project; schema changes go in a new file under
  `supabase/migrations/` and `src/integrations/supabase/types.ts` must be updated to match.
- Deployment steps live in `docs/DEPLOY.md`.
