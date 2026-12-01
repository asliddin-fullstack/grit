# Deploying AEGIS.OS

AEGIS.OS runs as a single Cloudflare Worker (SSR + static assets) talking to your own Supabase
project (Auth, Postgres, Storage). There are no server-side secrets: the only configuration is
the Supabase URL and publishable key, inlined at build time.

Placeholders used below:

- `<ref>` — your Supabase project ref (the `xxxx` in `https://xxxx.supabase.co`)
- `<domain>` — your production domain, e.g. `aegis.example.com`

Local dev runs on **http://localhost:8080**.

---

## 1. Create the Supabase project

1. Sign in at <https://supabase.com/dashboard> → **New project**.
2. Pick a **region close to your users** and a strong database password (store it in a password
   manager — `supabase link` / `db push` may ask for it).
3. When the project is ready, collect:
   - **Project URL**: Project Settings → Data API (or the **Connect** button) →
     `https://<ref>.supabase.co`
   - **Publishable key**: Project Settings → API Keys → `sb_publishable_…`
     (the legacy `anon` key also works).
4. Put them in `.env` at the repo root (copy `.env.example`):

   ```sh
   VITE_SUPABASE_URL=https://<ref>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

   Never put the `service_role` / secret key in `.env` — the app does not need it and every
   `VITE_*` value ships to the browser.

## 2. Apply the database schema

```sh
npx supabase login
npx supabase link --project-ref <ref>
npm run db:push
```

`db:push` applies `supabase/migrations/20261201000000_init.sql`, which creates:

- `public.hero_state` (one row per user, RLS: users can only see/modify their own row)
- RPC `save_hero_state(p_state jsonb, p_expected_version bigint) returns bigint`
- RPC `delete_my_account() returns void`
- Storage bucket `images` (public read, 2 MB limit, png/jpeg/webp/gif; users can only write
  under `<their user id>/…`)

Verify in the dashboard: Table Editor shows `hero_state`, Storage shows the `images` bucket.

## 3. Google sign-in (OAuth)

1. Open <https://console.cloud.google.com/> and create (or pick) a project.
2. **Google Auth Platform → Branding** (OAuth consent screen): app name `AEGIS.OS`, support
   email, and add `<domain>` and `supabase.co` under **Authorized domains**.
   **Audience**: set to _External_ and **Publish app** (otherwise only test users can sign in).
   **Data access**: scopes `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
3. **Google Auth Platform → Clients → Create client** → type **Web application**:
   - Authorized JavaScript origins: `https://<domain>` and `http://localhost:8080`
   - Authorized redirect URIs: **`https://<ref>.supabase.co/auth/v1/callback`**
4. Copy the **Client ID** and **Client secret**.
5. Supabase dashboard → **Authentication → Sign In / Providers → Google** → enable, paste the
   client ID and secret → **Save**.

## 4. Supabase redirect URLs

Supabase dashboard → **Authentication → URL Configuration**:

- **Site URL**: `https://<domain>`
- **Redirect URLs** (add each):
  - `https://<domain>/**`
  - `http://localhost:8080/**`
  - optionally `https://aegis-os.<your-subdomain>.workers.dev/**` while testing before the
    domain is attached

The app sends users back to `<origin>/` after Google or a magic link; anything not listed here
is rejected by Supabase and falls back to the Site URL.

### Email magic links (SMTP)

Email sign-in ("Email me a sign-in link") works out of the box, but Supabase's built-in email
sender is for testing only: it is **rate-limited to a few emails per hour (≈2/hour)** and may
only deliver to your project's team members. For production:

1. Create an account with an SMTP provider, e.g. [Resend](https://resend.com) (verify your
   `<domain>` there and create an API key).
2. Supabase → **Authentication → Emails → SMTP Settings** → enable custom SMTP:
   host `smtp.resend.com`, port `465`, user `resend`, password = the Resend API key,
   sender e.g. `no-reply@<domain>`.
3. Supabase → **Authentication → Rate Limits**: raise the email rate limit to what you need.
4. Optional: **Authentication → Emails → Templates → Magic Link** to customise the email text.

Magic links use PKCE, so they must be opened **in the same browser** that requested them.

## 5. Deploy to Cloudflare Workers

```sh
npx wrangler login
# .env must contain VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (step 1)
npm run deploy
```

`npm run deploy` runs `npm run build` (Vite + Nitro → `.output/`, plus
`.wrangler/deploy/config.json` pointing Wrangler at the generated config) and then
`wrangler deploy`. The Worker is named `aegis-os` (see `wrangler.jsonc`) and is reachable at
`https://aegis-os.<your-subdomain>.workers.dev` after the first deploy.

No runtime variables or secrets need to be set in the Cloudflare dashboard. If you change
`.env`, redeploy — the values are baked in at build time.

Sanity check without deploying: `npm run build && npx wrangler deploy --dry-run`.

## 6. Custom domain

1. Cloudflare dashboard → **Domain Registration → Register Domains** → buy `<domain>`
   (or add an existing domain to Cloudflare and switch its nameservers).
2. **Workers & Pages → aegis-os → Settings → Domains & Routes → Add → Custom domain** → enter
   `<domain>` (or a subdomain such as `app.<domain>`). Cloudflare creates the DNS record and TLS
   certificate automatically.
3. Make sure steps 3 and 4 use exactly this domain (Google authorized origin, Supabase Site URL
   and Redirect URLs).

## 7. Move existing data from the old app

Progress from the old (Lovable-hosted) app lives in a different database, so move it by hand:

1. In the **old** app: Settings → **Data Vault** → **Backup now** (optionally encrypt with a
   password). A `aegis-vault-<date>.json` file downloads.
2. In the **new** app: sign in, then Settings → **Data Vault** → **Import vault…** and pick the
   file (enter the password if you encrypted it).
3. Your hero is saved to your new account and syncs to other devices from then on.

## Updating

- Code: `npm run deploy`.
- Schema: add a new file to `supabase/migrations/` (`npx supabase migration new <name>`), update
  `src/integrations/supabase/types.ts` (`npx supabase gen types typescript --linked`), then
  `npm run db:push`.
