import { chromium, type FullConfig } from "@playwright/test";
import { MockBackend } from "./fixtures/mock-supabase";
import { seedSession } from "./fixtures";
import { baseState } from "./fixtures/state";

// Warm the Vite dev server: the first visit to each route compiles it and may trigger a
// dependency re-optimisation + full reload, which would otherwise land inside a test.
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL!;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ baseURL, timezoneId: "UTC" });
    const backend = new MockBackend();
    backend.setRemote(baseState(), 1);
    await backend.attach(context);
    const page = await context.newPage();
    await page.goto("/auth", { timeout: 120_000 });
    await seedSession(context, backend);
    for (const path of [
      "/",
      "/habits",
      "/quests",
      "/library",
      "/shop",
      "/timer",
      "/trophies",
      "/",
    ]) {
      await page.goto(path, { timeout: 120_000 });
      await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => undefined);
      await page.waitForTimeout(500);
    }
  } finally {
    await browser.close();
  }
}
