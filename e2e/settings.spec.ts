import type { Page } from "@playwright/test";
import { baseState, expect, expectRemote, quest, test, type Json } from "./fixtures";

type S = Json & {
  hero: { name: string };
  quests: Array<{ title: string }>;
  settings: { theme: string; font: string };
};
const st = (s: Json) => s as S;

test.use({ remoteState: baseState({ quests: [quest("Kept quest")] }) });

async function openSettings(page: Page, tab?: string) {
  await page.getByRole("button", { name: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await expect(dialog).toBeVisible();
  if (tab) await dialog.getByRole("button", { name: tab, exact: true }).click();
  return dialog;
}

async function rename(page: Page, name: string) {
  const dialog = await openSettings(page, "profile");
  await dialog.getByRole("textbox", { name: "Hero name" }).fill(name);
  // Saving closes the dialog.
  await dialog.getByRole("button", { name: "Save profile" }).click();
  await expect(dialog).toBeHidden();
}

test("profile name is saved", async ({ signedIn: page, backend }) => {
  await rename(page, "Arthas");
  await expect(page.getByRole("heading", { name: "Arthas" })).toBeVisible();
  await expectRemote(backend, (s) => st(s).hero.name === "Arthas");
});

test("theme and font apply to the document and sync", async ({ signedIn: page, backend }) => {
  const dialog = await openSettings(page, "appearance");
  await dialog.getByRole("button", { name: "parchment" }).click();
  await dialog.getByRole("button", { name: /^Inter Modern sans/ }).click();
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "parchment");
  await expect(html).toHaveAttribute("data-font", "modern");
  await expectRemote(
    backend,
    (s) => st(s).settings.theme === "parchment" && st(s).settings.font === "modern",
  );
});
