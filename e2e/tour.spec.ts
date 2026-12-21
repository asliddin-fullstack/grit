import { baseState, expect, expectRemote, habit, openApp, test, type Json } from "./fixtures";

const NEW_PLAYER_SETTINGS = { theme: "stone", font: "cinzel", sound: false, haptics: false };
const tourSeen = (s: Json) => (s as { settings?: { tourSeen?: boolean } }).settings?.tourSeen;

test.describe("a brand-new hero", () => {
  test.use({ remoteState: baseState({ settings: NEW_PLAYER_SETTINGS, trophies: [] }) });

  test("sees the tour; Skip closes it for good", async ({ signedIn: page, backend }) => {
    const tour = page.getByRole("dialog", { name: "Getting started" });
    await expect(tour.getByRole("heading", { name: "Welcome to Grit" })).toBeVisible();
    await tour.getByRole("button", { name: "Skip" }).click();
    await expect(tour).toBeHidden();
    await expectRemote(backend, (s) => tourSeen(s) === true);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Tester" })).toBeVisible();
    await expect(tour).toBeHidden();
  });

  test("can pick a language on the first card", async ({ signedIn: page }) => {
    const tour = page.getByRole("dialog", { name: "Getting started" });
    await tour.getByRole("radio", { name: "Русский" }).click();
    await expect(page.getByRole("dialog", { name: "Знакомство с Grit" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Добро пожаловать в Grit" })).toBeVisible();
  });

  test("Next and Back walk the cards; the last one opens Add Habit", async ({ signedIn: page }) => {
    const tour = page.getByRole("dialog", { name: "Getting started" });
    await tour.getByRole("button", { name: "Next" }).click();
    await expect(tour.getByRole("heading", { name: "Tick off your habits" })).toBeVisible();
    await tour.getByRole("button", { name: "Back" }).click();
    await expect(tour.getByRole("heading", { name: "Welcome to Grit" })).toBeVisible();
    for (let i = 0; i < 4; i++) await tour.getByRole("button", { name: "Next" }).click();
    await expect(tour.getByText("5 of 5")).toBeVisible();
    await tour.getByRole("button", { name: "Let's go" }).click();
    await expect(tour).toBeHidden();
    await expect(page).toHaveURL(/\/habits$/);
    await expect(page.getByRole("dialog", { name: "Add Habit" })).toBeVisible();
  });
});

test.describe("a returning hero who never had the flag", () => {
  test.use({
    remoteState: baseState({ settings: NEW_PLAYER_SETTINGS, habits: [habit("Read")] }),
  });

  test("does not see the tour, but can open it again from Settings", async ({ signedIn: page }) => {
    await openApp(page, "/");
    await expect(page.getByRole("heading", { name: "Tester" })).toBeVisible();
    const tour = page.getByRole("dialog", { name: "Getting started" });
    await expect(tour).toBeHidden();
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Show the beginner tour again" }).click();
    await expect(tour).toBeVisible();
  });
});
