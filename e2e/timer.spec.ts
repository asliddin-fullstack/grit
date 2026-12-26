import type { Page } from "@playwright/test";
import { baseState, expect, expectRemote, test, type Json } from "./fixtures";

/** The timer is a dialog opened from the rail. */
async function openTimer(page: Page) {
  await page.getByRole("navigation").getByRole("button", { name: "Open focus timer" }).click();
  const dialog = page.getByRole("dialog", { name: "Focus Timer" });
  await expect(dialog).toBeVisible();
  return dialog;
}

type S = Json & {
  hero: { xp: Record<string, number> };
  coins: Record<string, number>;
  timer: { startedAt: number; attribute: string } | null;
};
const st = (s: Json) => s as S;

test.describe("idle timer", () => {
  test.use({ remoteState: baseState() });

  test.beforeEach(async ({ signedIn: page }) => {
    await openTimer(page);
  });

  test("start persists the running timer; abandon clears it without paying", async ({
    page,
    backend,
  }) => {
    await page.getByRole("button", { name: "AGI · Agility" }).click();
    await page.getByRole("button", { name: "▶ Start Session" }).click();
    await expect(page.getByRole("dialog").getByText("Tracking Agility")).toBeVisible();
    await expectRemote(backend, (s) => st(s).timer?.attribute === "agi");

    await page.getByRole("button", { name: "Abandon" }).click();
    await expect(page.getByRole("button", { name: "▶ Start Session" })).toBeVisible();
    await expectRemote(backend, (s) => st(s).timer === null);
    expect(st(backend.remoteState()!).hero.xp.agi).toBe(0);
  });

  test("manual log banks minutes as XP with the auto coin reward", async ({ page, backend }) => {
    // The manual log is folded away until opened.
    await page.getByText("Manual Log — Backfill Time").click();
    await page.getByRole("spinbutton").first().fill("45");
    await page.getByRole("button", { name: /^\+ Bank/ }).click();
    await expect(page.getByText("Logged 45 XP into Strength + 4 bronze")).toBeVisible();
    await expectRemote(backend, (s) => st(s).hero.xp.str === 45 && st(s).coins.bronze === 4);
  });
});

test.describe("running timer", () => {
  test.use({
    remoteState: baseState({
      timer: { startedAt: Date.now() - 25 * 60_000 - 5_000, attribute: "int" },
    }),
  });

  test("a timer started elsewhere keeps running; stopping banks elapsed minutes", async ({
    signedIn: page,
    backend,
  }) => {
    const dialog = await openTimer(page);
    await expect(dialog.getByText("Tracking Intellect")).toBeVisible();
    await page.getByRole("button", { name: "Stop & Bank XP" }).click();
    await expect(page.getByText(/^Banked 2[56] XP into Intellect \+ 2 bronze$/)).toBeVisible();
    await expectRemote(
      backend,
      (s) => st(s).timer === null && st(s).hero.xp.int >= 25 && st(s).coins.bronze === 2,
    );
  });
});
