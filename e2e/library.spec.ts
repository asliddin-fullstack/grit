import type { Page } from "@playwright/test";
import { baseState, book, expect, expectRemote, navTo, test, type Json } from "./fixtures";

const NOVEL = book("Short novel", { totalPages: 20, attribute: "int" });

type B = { id: string; title: string; pagesRead: number; totalPages: number; finishedAt?: number };
type S = Json & {
  hero: { xp: Record<string, number> };
  coins: Record<string, number>;
  library: B[];
};
const st = (s: Json) => s as S;

const card = (page: Page, title: string) =>
  page
    .locator(".metallic-bevel")
    .filter({ has: page.getByRole("heading", { name: title, exact: true, level: 3 }) });

test.use({ remoteState: baseState({ library: [NOVEL] }) });

test.beforeEach(async ({ signedIn: page }) => {
  await navTo(page, "Library");
  await expect(page.getByRole("heading", { name: "Library", level: 1 })).toBeVisible();
});

test("add a tome", async ({ page, backend }) => {
  await page.getByRole("button", { name: "+ Add Tome" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Tome" });
  await dialog.getByLabel("Title").fill("Big atlas");
  await dialog.getByLabel("Total pages").fill("300");
  await dialog.getByRole("button", { name: "Add book" }).click();
  await expect(dialog).toBeHidden();
  await expect(card(page, "Big atlas")).toContainText("0 / 300 pages");
  await expect(page.getByText("Shelves — 2")).toBeVisible();
  await expectRemote(backend, (s) => st(s).library.some((b) => b.title === "Big atlas"));
});

test("logging pages pays XP and bronze; finishing pays silver and unlocks the trophy", async ({
  page,
  backend,
}) => {
  const c = card(page, NOVEL.title as string);
  await c.getByRole("spinbutton").fill("10");
  await c.getByRole("button", { name: "+ Log Pages" }).click();
  await expect(c).toContainText("10 / 20 pages");
  await expectRemote(backend, (s) => st(s).hero.xp.int === 10 && st(s).coins.bronze === 1);

  // Over-logging is clamped to the book's length.
  await c.getByRole("spinbutton").fill("50");
  await c.getByRole("button", { name: "+ Log Pages" }).click();
  await expect(c).toContainText("20 / 20 pages");
  await expect(c.getByText("★ Tome Finished")).toBeVisible();
  await expect(page.getByText("🏆 Trophy: First Tome Finished")).toBeVisible();
  await expectRemote(
    backend,
    (s) =>
      st(s).hero.xp.int === 20 &&
      st(s).coins.bronze === 2 &&
      st(s).coins.silver === 1 &&
      !!st(s).library[0].finishedAt,
  );
});

test("delete happens at once, with undo", async ({ page, backend }) => {
  const c = card(page, NOVEL.title as string);
  await c.getByRole("button", { name: "Delete book" }).click();
  await expect(c).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(c).toBeVisible();
  await c.getByRole("button", { name: "Delete book" }).click();
  await expect(c).toHaveCount(0);
  await expectRemote(backend, (s) => st(s).library.length === 0);
});
