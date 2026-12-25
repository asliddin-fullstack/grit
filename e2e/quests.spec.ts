import type { Page } from "@playwright/test";
import { baseState, expect, expectRemote, navTo, quest, test, type Json } from "./fixtures";

const ESSAY = quest("Write essay", { attribute: "int", minutes: 30, tags: ["work"], order: 0 });
const DISHES = quest("Do the dishes", { attribute: "vit", minutes: 15, tags: ["home"], order: 1 });

type Q = { id: string; title: string; completedAt?: number; tags?: string[]; minutes: number };
type S = Json & {
  hero: { xp: Record<string, number> };
  coins: Record<string, number>;
  quests: Q[];
};
const st = (s: Json) => s as S;

/** A quest card (QuestCard has no landmark role; its title is an h4). */
const card = (page: Page, title: string) =>
  page
    .locator(".metallic-bevel")
    .filter({ has: page.getByRole("heading", { name: title, exact: true, level: 4 }) });

test.describe("quest log", () => {
  test.use({ remoteState: baseState({ quests: [ESSAY, DISHES] }) });

  test.beforeEach(async ({ signedIn: page }) => {
    await navTo(page, "Quest Log");
    await expect(page.getByRole("heading", { name: "Quest Log", level: 1 })).toBeVisible();
  });

  test("add a quest with minutes and tags", async ({ page, backend }) => {
    await page.getByRole("button", { name: "+ Add Quest" }).click();
    const dialog = page.getByRole("dialog", { name: "Forge New Quest" });
    await dialog.getByPlaceholder("Quest title").fill("Gym session");
    await dialog.getByPlaceholder("Minutes").fill("45");
    await dialog.getByText("More options").click();
    await dialog.getByLabel("Tags").fill("health");
    await dialog.getByRole("button", { name: "Add quest" }).click();
    await expect(dialog).toBeHidden();
    await expect(card(page, "Gym session")).toContainText("45m · 45 XP");
    await expect(page.getByText("Active — 3")).toBeVisible();
    await expectRemote(backend, (s) => {
      const q = st(s).quests.find((x) => x.title === "Gym session");
      return q?.minutes === 45 && q.tags?.includes("health");
    });
  });

  test("a weekly quest comes back after it's claimed", async ({ page, backend }) => {
    await page.getByRole("button", { name: "+ Add Quest" }).click();
    const dialog = page.getByRole("dialog", { name: "Forge New Quest" });
    await dialog.getByPlaceholder("Quest title").fill("Water the plants");
    await dialog.getByText("More options").click();
    await dialog
      .getByRole("group", { name: "Repeat" })
      .getByRole("button", { name: "Weekly" })
      .click();
    await dialog.getByRole("button", { name: "Add quest" }).click();
    await expect(card(page, "Water the plants")).toContainText("Weekly");
    await card(page, "Water the plants").getByRole("button", { name: "Claim" }).click();
    await expect(page.getByText("Completed — 1")).toBeVisible();
    await expect(page.getByText("Active — 3")).toBeVisible();
    await expectRemote(backend, (s) => {
      const qs = (
        st(s).quests as Array<{
          title: string;
          completedAt?: number;
          repeat?: string;
          dueDate?: string;
        }>
      ).filter((q) => q.title === "Water the plants");
      return (
        qs.length === 2 &&
        qs.some((q) => q.completedAt) &&
        qs.some((q) => !q.completedAt && q.repeat === "weekly" && q.dueDate)
      );
    });
  });

  test("claiming pays minutes as XP plus the coin reward and moves it to Completed", async ({
    page,
    backend,
  }) => {
    await card(page, ESSAY.title as string)
      .getByRole("button", { name: "Claim" })
      .click();
    await expect(page.getByText("Completed — 1")).toBeVisible();
    await expect(page.getByText("Active — 1")).toBeVisible();
    await expect(
      card(page, ESSAY.title as string).getByRole("button", { name: "Claim" }),
    ).toHaveCount(0);
    await expectRemote(
      backend,
      (s) =>
        st(s).hero.xp.int === 30 &&
        st(s).coins.bronze === 3 &&
        !!st(s).quests.find((q) => q.id === ESSAY.id)?.completedAt,
    );
  });

  test("tag filter narrows the list and clear restores it", async ({ page }) => {
    await page.getByRole("button", { name: "work", exact: true }).click();
    await expect(card(page, ESSAY.title as string)).toBeVisible();
    await expect(card(page, DISHES.title as string)).toHaveCount(0);
    await expect(page.getByText("Active — 1")).toBeVisible();

    await page.getByRole("button", { name: "clear" }).click();
    await expect(card(page, DISHES.title as string)).toBeVisible();
    await expect(page.getByText("Active — 2")).toBeVisible();
  });

  test("delete happens at once, with undo", async ({ page, backend }) => {
    const target = card(page, DISHES.title as string);
    await target.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(target).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(target).toBeVisible();

    await target.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(target).toHaveCount(0);
    await expectRemote(backend, (s) => st(s).quests.every((q) => q.id !== DISHES.id));
  });
});

test.describe("trophies", () => {
  const done = Array.from({ length: 9 }, (_, i) =>
    quest(`Old quest ${i}`, { minutes: 1, completedAt: Date.now() - 3_600_000, order: i + 1 }),
  );
  const TENTH = quest("Tenth quest", { minutes: 1, order: 0 });
  test.use({ remoteState: baseState({ quests: [TENTH, ...done] }) });

  test("the 10th claimed quest unlocks a trophy, shown as a toast and on the wall", async ({
    signedIn: page,
    backend,
  }) => {
    await navTo(page, "Trophy Wall");
    const tile = page
      .locator(".metallic-bevel")
      .filter({ has: page.getByRole("heading", { name: "10 Quests Forged" }) });
    await expect(tile).toContainText("🔒");

    await navTo(page, "Quest Log");
    await card(page, TENTH.title as string)
      .getByRole("button", { name: "Claim" })
      .click();
    await expect(page.getByText("🏆 Trophy: 10 Quests Forged")).toBeVisible();
    await expectRemote(backend, (s) =>
      (s.trophies as Array<{ id: string }>).some((t) => t.id === "quests-10"),
    );

    await navTo(page, "Trophy Wall");
    await expect(tile).toContainText("🏆");
  });
});
