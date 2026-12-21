import type { Page } from "@playwright/test";
import {
  baseState,
  cacheKey,
  expect,
  expectRemote,
  openApp,
  seedSession,
  syncStatus,
  test,
} from "./fixtures";

const CONFLICT = /Updated from another device/;
const heroName = (s: Record<string, unknown>) => (s.hero as { name: string }).name;

async function rename(page: Page, name: string) {
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("Hero name").fill(name);
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

test("loading a quiet hero writes nothing, even after the scheduler's first tick", async ({
  signedIn: page,
  backend,
}) => {
  await page.waitForTimeout(5_000);
  expect(backend.saves()).toHaveLength(0);
  await expect(syncStatus(page, "saved")).toBeVisible();
});

test("saves go through save_hero_state with the last known version", async ({
  signedIn: page,
  backend,
}) => {
  await rename(page, "First");
  await expect.poll(() => backend.version).toBe(2);
  await rename(page, "Second");
  await expect.poll(() => backend.version).toBe(3);
  await expect(syncStatus(page, "saved")).toBeVisible();

  const saves = backend.saves();
  expect(saves.map((s) => s.p_expected_version)).toEqual([1, 2]);
  expect(saves.map((s) => heroName(s.p_state))).toEqual(["First", "Second"]);
  for (const s of saves) expect(typeof s.p_state.__saveId).toBe("string");
  expect(heroName(backend.remoteState()!)).toBe("Second");
  const cache = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), cacheKey());
  expect(cache).toMatchObject({ version: 3, dirty: false });
});

test("first sign-in with no row uploads the hero with expected version 0", async ({
  page,
  context,
  backend,
}) => {
  backend.setRemote(null);
  await seedSession(context, backend);
  await openApp(page, "/");
  // The first upload creates the row; the day rollover may save again right after it.
  await expect.poll(() => backend.saves().length).toBeGreaterThan(0);
  expect(backend.saves()[0].p_expected_version).toBe(0);
});

test("a change from another device wins over a stale local edit (conflict toast)", async ({
  signedIn: page,
  backend,
}) => {
  backend.writeFromOtherDevice((s) => ({ ...s, hero: { ...(s.hero as object), name: "Remote" } }));
  await rename(page, "Local");
  await expect(page.getByText(CONFLICT)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Remote" })).toBeVisible();
  expect(heroName(backend.remoteState()!)).toBe("Remote");
  expect(backend.version).toBe(2);
  // The stale tab never retried an overwrite.
  expect(backend.saves().map((s) => s.p_expected_version)).toEqual([1]);
});

test("a stale second tab never overwrites newer data from the first tab", async ({
  signedIn: tabA,
  context,
  backend,
}) => {
  const tabB = await context.newPage();
  await openApp(tabB, "/");
  await rename(tabB, "From B");
  await expect.poll(() => backend.version).toBe(2);

  await rename(tabA, "From A");
  await expect(tabA.getByText(CONFLICT)).toBeVisible();
  await expect(tabA.getByRole("heading", { name: "From B" })).toBeVisible();
  expect(heroName(backend.remoteState()!)).toBe("From B");
  expect(backend.version).toBe(2);
});

test("backend down shows Offline, then recovers and uploads the edit", async ({
  signedIn: page,
  backend,
}) => {
  backend.offline = true;
  await rename(page, "Offline Edit");
  await expect(syncStatus(page, "offline")).toBeVisible();
  // The edit is kept on this device meanwhile.
  const cache = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), cacheKey());
  expect(cache.dirty).toBe(true);
  expect(cache.state.hero.name).toBe("Offline Edit");

  backend.offline = false;
  await expect(syncStatus(page, "saved")).toBeVisible({ timeout: 15_000 });
  await expectRemote(backend, (s) => heroName(s) === "Offline Edit");
  expect(heroName(backend.remoteState()!)).toBe("Offline Edit");
});

test("reloading right after a change does not lose it", async ({ signedIn: page, backend }) => {
  await rename(page, "Before Reload");
  // Reload inside the 1s save debounce: pagehide must flush (keepalive) or the cache recovers it.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Before Reload" })).toBeVisible();
  await expectRemote(backend, (s) => heroName(s) === "Before Reload");
  await expect(syncStatus(page, "saved")).toBeVisible();
});

test("closing the tab right after a change does not lose it", async ({
  signedIn: page,
  context,
  backend,
}) => {
  await rename(page, "Before Close");
  await page.close({ runBeforeUnload: true });
  const next = await context.newPage();
  await openApp(next, "/");
  await expect(next.getByRole("heading", { name: "Before Close" })).toBeVisible();
  await expectRemote(backend, (s) => heroName(s) === "Before Close");
  // No conflict: the recovered edit was ours.
  await expect(next.getByText(CONFLICT)).toHaveCount(0);
});

test.describe("dirty cache from an older version", () => {
  test.use({
    remoteState: baseState({
      hero: { name: "Server", xp: { str: 0, agi: 0, int: 0, vit: 0, cha: 0 } },
    }),
  });
  test("remote wins over an offline edit based on an older version", async ({
    page,
    context,
    backend,
    remoteState,
  }) => {
    backend.setRemote(remoteState, 5);
    await seedSession(context, backend);
    const stale = {
      ...remoteState!,
      hero: { ...(remoteState!.hero as object), name: "Old Cache" },
    };
    await context.addInitScript(
      ([k, v]) => {
        if (!sessionStorage.getItem("e2e-cache")) {
          sessionStorage.setItem("e2e-cache", "1");
          localStorage.setItem(k, v);
        }
      },
      [
        cacheKey(),
        JSON.stringify({
          state: stale,
          version: 3,
          dirty: true,
          pending: [],
          confirmed: [],
          savedAt: 1,
        }),
      ],
    );
    await openApp(page, "/");
    await expect(page.getByRole("heading", { name: "Server" })).toBeVisible();
    await expect(page.getByText(CONFLICT)).toBeVisible();
    expect(backend.saves()).toHaveLength(0);
  });
});
