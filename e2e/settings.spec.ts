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
  const dialog = await openSettings(page, "Profile");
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
  const dialog = await openSettings(page, "Appearance");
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

test("switching to Russian changes the app at once and syncs", async ({
  signedIn: page,
  backend,
}) => {
  await page.getByRole("button", { name: "Language" }).first().click();
  await page.getByRole("menuitemradio", { name: /Русский/ }).click();
  await expect(page.getByRole("link", { name: "Привычки" }).first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await expectRemote(backend, (s) => (st(s).settings as { language?: string }).language === "ru");
  // This browser remembers it too, so the sign-in page shows Russian after signing out.
  expect(await page.evaluate(() => localStorage.getItem("grit.lang"))).toBe("ru");
});

test("the language button in the rail switches without opening Settings", async ({
  signedIn: page,
  backend,
}) => {
  await page.getByRole("button", { name: "Language" }).first().click();
  await page.getByRole("menuitemradio", { name: /Oʻzbekcha/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "uz");
  await expect(page.getByRole("button", { name: "Til" }).first()).toContainText("UZ");
  await expectRemote(backend, (s) => (st(s).settings as { language?: string }).language === "uz");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("the top bar has the language button", async ({ signedIn: page }) => {
    await page.getByRole("button", { name: "Language" }).click();
    await page.getByRole("menuitemradio", { name: /Русский/ }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    await expect(page.getByRole("menuitemradio")).toHaveCount(0);
  });
});

test.describe("an account saved with a language Grit no longer offers", () => {
  test.use({
    remoteState: baseState({ quests: [quest("Kept quest")], settings: { language: "es" } }),
  });
  test("shows English", async ({ signedIn: page }) => {
    await expect(page.getByRole("link", { name: "Habits" }).first()).toBeVisible();
  });
});

test("the sign-in page switches language without signing in", async ({ page }) => {
  await page.goto("/auth");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await page.getByRole("radio", { name: "Oʻzbekcha" }).click();
  await expect(page.getByRole("button", { name: "Google orqali kirish" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Google orqali kirish" })).toBeVisible();
});

test("reminders tab offers a daily reminder time", async ({ signedIn: page }) => {
  // Headless Chrome reports notifications as blocked; act as if the user was never asked.
  await page.evaluate(() =>
    Object.defineProperty(Notification, "permission", { get: () => "default" }),
  );
  const dialog = await openSettings(page, "Reminders");
  await expect(dialog.getByRole("heading", { name: "Daily reminder" })).toBeVisible();
  await expect(dialog.getByLabel("Remind me at")).toHaveValue("20:00");
  await expect(dialog.getByRole("button", { name: "Turn on" })).toBeEnabled();
});

test("blocked notifications explain how to allow them", async ({ signedIn: page }) => {
  await page.evaluate(() =>
    Object.defineProperty(Notification, "permission", { get: () => "denied" }),
  );
  const dialog = await openSettings(page, "Reminders");
  await expect(dialog.getByText(/Notifications are blocked for Grit/)).toBeVisible();
});
