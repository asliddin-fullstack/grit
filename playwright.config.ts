import { defineConfig } from "@playwright/test";
import { E2E_PORT, E2E_PUBLISHABLE_KEY, E2E_SUPABASE_URL } from "./e2e/fixtures/env";

// E2E runs the real app on the Vite dev server against an in-memory Supabase mock
// (e2e/fixtures/mock-supabase.ts) served through `context.route`. The env vars below win over
// .env (Vite's loadEnv lets process.env override files), so a real project is never contacted;
// the mock also aborts and records any request to another Supabase host.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 4,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    browserName: "chromium",
    baseURL: `http://localhost:${E2E_PORT}`,
    timezoneId: "UTC",
    locale: "en-US",
    viewport: { width: 1280, height: 900 },
    trace: "retain-on-failure",
    acceptDownloads: true,
    // The HUD bloom renders on the CPU in headless runs; reduced motion keeps it to one frame.
    reducedMotion: "reduce",
  },
  webServer: {
    command: `npx vite dev --port ${E2E_PORT} --strictPort`,
    url: `http://localhost:${E2E_PORT}/auth`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: E2E_SUPABASE_URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: E2E_PUBLISHABLE_KEY,
      // Any key works: the tests never reach a real push service.
      VITE_VAPID_PUBLIC_KEY:
        "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U",
    },
  },
});
