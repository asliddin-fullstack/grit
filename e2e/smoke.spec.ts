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
