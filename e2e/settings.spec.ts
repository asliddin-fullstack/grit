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

for (const encrypted of [false, true]) {
  test(`vault export then import restores the hero (${encrypted ? "encrypted" : "plain"})`, async ({
    signedIn: page,
    backend,
  }, testInfo) => {
    const dialog = await openSettings(page, "Data Vault");
    if (encrypted) {
      await dialog.getByRole("checkbox", { name: "Encrypt with password" }).check();
      await dialog.getByPlaceholder("Password (min 6 chars)").fill("hunter22");
    }
    const downloading = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "⬆ Backup now" }).click();
    // The confirmation only shows for 2s, so check it before saving the file.
    await expect(
      dialog.getByText(encrypted ? "Encrypted vault exported." : "Vault exported."),
    ).toBeVisible();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(encrypted ? /\.enc\.json$/ : /\d\.json$/);
    const file = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(file);
    await dialog.getByRole("button", { name: "Close" }).click();

    await rename(page, "Changed");
    await expectRemote(backend, (s) => st(s).hero.name === "Changed");

    const vault = await openSettings(page, "Data Vault");
    await vault.locator('input[type="file"]').setInputFiles(file);
    if (encrypted) {
      const pw = page.getByRole("dialog", { name: "Decrypt vault" });
      await pw.getByPlaceholder("Password").fill("hunter22");
      await pw.getByRole("button", { name: "Decrypt" }).click();
    }
    const preview = page.getByRole("dialog", { name: "Import Preview" });
    await expect(preview).toContainText(encrypted ? "encrypted ·" : "exported");
    await expect(preview).toContainText("Changed → Tester");
    await preview.getByRole("button", { name: "Restore (replace)" }).click();
    await expect(vault.getByText("Vault restored (replace).")).toBeVisible();
    await expectRemote(
      backend,
      (s) => st(s).hero.name === "Tester" && st(s).quests.some((q) => q.title === "Kept quest"),
    );
  });
}
