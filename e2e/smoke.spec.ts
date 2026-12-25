import { baseState, expect, openApp, test } from "./fixtures";

test("signed-in hero lands on the dashboard with the remote state", async ({
  signedIn: page,
  backend,
}) => {
  await expect(page).toHaveTitle(/— Grit$/);
  await expect(page.getByRole("heading", { name: "Tester" })).toBeVisible();
  await expect(page.getByText("Level 1 • Rookie")).toBeVisible();
  // A quiet seeded state causes no save on load.
  expect(backend.saves()).toHaveLength(0);
  expect(backend.called("GET", "/rest/v1/hero_state")).toHaveLength(1);
});

test.describe("a high-level hero", () => {
  // Level 30 with only the trophies baseState records: before the fix, the empty placeholder
  // state that exists before the cloud copy loads ran the rollover and popped "Promoted: Rookie".
  test.use({
    remoteState: baseState({
      hero: { name: "Veteran", xp: { str: 200, agi: 200, int: 685, vit: 12175, cha: 120 } },
      levelRewardedUpTo: 29,
    }),
  });

  test("loading a page shows no trophy pop-up", async ({ signedIn: page }) => {
    const seen: string[] = [];
    await page.exposeFunction("seenTrophy", (t: string) => seen.push(t));
    await page.addInitScript(() => {
      new MutationObserver(() => {
        const el = Array.from(document.querySelectorAll("div")).find((d) =>
          d.textContent?.startsWith("🏆 Trophy:"),
        );
        if (el)
          (window as unknown as { seenTrophy: (t: string) => void }).seenTrophy(el.textContent!);
      }).observe(document, { subtree: true, childList: true });
    });
    await openApp(page, "/habits");
    await page.waitForTimeout(1500);
    expect(seen).toEqual([]);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the bottom bar reaches the main pages, and More opens the full menu", async ({
    signedIn: page,
  }) => {
    const bar = page.getByRole("navigation", { name: "Main navigation" });
    await bar.getByRole("link", { name: "Habits" }).click();
    await expect(page).toHaveURL(/\/habits$/);
    await expect(bar.getByRole("link", { name: "Habits" })).toHaveAttribute("aria-current", "page");
    await bar.getByRole("button", { name: "More" }).click();
    const menu = page.getByRole("dialog", { name: "Navigation" });
    await menu.getByRole("link", { name: "Trophy Wall" }).click();
    await expect(page).toHaveURL(/\/trophies$/);
  });

  test("quick add opens a new habit from any page", async ({ signedIn: page }) => {
    await page.getByRole("button", { name: "Quick add" }).click();
    await page.getByRole("menuitem", { name: "New habit" }).click();
    await expect(page).toHaveURL(/\/habits$/);
    await expect(page.getByRole("dialog", { name: "Add Habit" })).toBeVisible();
  });
});

test("the rail collapses to icons and remembers it", async ({ signedIn: page }) => {
  const rail = page.getByRole("navigation", { name: "Navigation" });
  await rail.getByRole("button", { name: "Collapse panel" }).click();
  await expect(rail.getByText("Build habits that stick")).toHaveCount(0);
  await expect(rail.getByRole("link", { name: "Habits" })).toBeVisible();
  await page.reload();
  await expect(rail.getByRole("button", { name: "Expand panel" })).toBeVisible();
  await rail.getByRole("button", { name: "Expand panel" }).click();
  await expect(rail.getByText("Build habits that stick")).toBeVisible();
});

test("settings open from the rail", async ({ signedIn: page }) => {
  await page
    .getByRole("navigation", { name: "Navigation" })
    .getByRole("button", { name: "Settings" })
    .click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
});

test("the old timer address opens the timer dialog", async ({ signedIn: page }) => {
  await page.goto("/timer");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("dialog", { name: "Focus Timer" })).toBeVisible();
});

test("the dashboard hides the Quest Log when there are no open quests", async ({
  signedIn: page,
}) => {
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Quest Log" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: /^Intellect: level/ }).first()).toBeAttached();
});

test("the share button makes a progress card image", async ({ signedIn: page }) => {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Share my progress" }).click();
  expect((await download).suggestedFilename()).toBe("grit-progress.png");
  await expect(page.getByText("Progress card saved as an image")).toBeVisible();
});
