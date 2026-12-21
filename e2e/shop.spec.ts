import type { Page } from "@playwright/test";
import { baseState, expect, expectRemote, navTo, shopItem, test, type Json } from "./fixtures";

const NAP = shopItem("Nap", "silver", 1);
const MOVIE = shopItem("Movie night", "gold", 1);

type S = Json & {
  coins: Record<string, number>;
  shop: Array<{ name: string }>;
  purchases: Array<{ name: string }>;
};
const st = (s: Json) => s as S;

const card = (page: Page, name: string) =>
  page
    .locator(".metallic-bevel")
    .filter({ has: page.getByRole("heading", { name, exact: true, level: 3 }) });

test.use({
  remoteState: baseState({
    shop: [NAP, MOVIE],
    coins: { gold: 0, silver: 1, bronze: 12 },
  }),
});

test.beforeEach(async ({ signedIn: page }) => {
  await navTo(page, "Shop");
  await expect(page.getByRole("heading", { name: "Shop", level: 1 })).toBeVisible();
});

test("buy an affordable reward; unaffordable ones are disabled", async ({ page, backend }) => {
  await expect(
    card(page, MOVIE.name as string).getByRole("button", { name: "Purchase" }),
  ).toBeDisabled();

  await card(page, NAP.name as string)
    .getByRole("button", { name: "Purchase" })
    .click();
  await expect(page.getByText("Acquired: Nap")).toBeVisible();
  await expect(page.getByText("🏆 Trophy: First Spend")).toBeVisible();
  const history = page.getByRole("region", { name: "Purchase history" });
  await expect(history.getByText("Nap")).toBeVisible();
  await expect(history.getByText("Today")).toBeVisible();
  await expectRemote(
    backend,
    (s) => st(s).coins.silver === 0 && st(s).purchases.some((p) => p.name === "Nap"),
  );
});

test("add a reward and exchange coins from the shop header", async ({ page, backend }) => {
  await page.getByRole("button", { name: "+ New reward" }).first().click();
  const add = page.getByRole("dialog", { name: "Add Reward" });
  await add.getByPlaceholder("Reward name").fill("Game hour");
  await add.getByRole("button", { name: "+ Add" }).click();
  await expect(page.getByText("Added: Game hour")).toBeVisible();
  await expect(add).toHaveCount(0);

  await page.getByRole("button", { name: "⇄ Exchange coins" }).click();
  const dialog = page.getByRole("dialog", { name: "Coin Exchange" });
  await dialog.getByRole("button", { name: /12 bronze → 1 silver/i }).click();
  await expect(page.getByText("Exchanged 12 bronze → 1 silver")).toBeVisible();
  // Not enough silver for gold: refused with a reason, balances untouched.
  await dialog.getByRole("button", { name: /20 silver → 1 gold/i }).click();
  await expect(page.getByText("Not enough silver")).toBeVisible();

  await expectRemote(
    backend,
    (s) =>
      st(s).coins.bronze === 0 &&
      st(s).coins.silver === 2 &&
      st(s).shop.some((i) => i.name === "Game hour"),
  );
});

test("remove a reward after confirmation", async ({ page, backend }) => {
  await card(page, MOVIE.name as string)
    .getByRole("button", { name: "Remove" })
    .click();
  await page
    .getByRole("dialog", { name: "Remove this reward?" })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(card(page, MOVIE.name as string)).toHaveCount(0);
  await expectRemote(backend, (s) => st(s).shop.length === 1);
});
