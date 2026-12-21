import { expect, test } from "./fixtures";

test.describe("legal pages", () => {
  for (const [path, heading, title] of [
    ["/privacy", "Privacy Policy", "Privacy Policy — Grit"],
    ["/terms", "Terms of Service", "Terms of Service — Grit"],
  ] as const) {
    test(`${path} is public and has no app sidebar`, async ({ page, backend }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page).toHaveTitle(title);
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
      // The app shell (side rail / mobile header) is not rendered on public pages.
      await expect(page.getByRole("button", { name: "Open navigation" })).toHaveCount(0);
      expect(backend.called("GET", "/rest/v1/hero_state")).toHaveLength(0);
    });
  }

  test("the sign-in page links to both", async ({ page }) => {
    await page.goto("/auth");
    await page.getByRole("link", { name: "Privacy Policy" }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await page.goto("/auth");
    await page.getByRole("link", { name: "Terms of Service" }).click();
    await expect(page).toHaveURL(/\/terms$/);
  });
});
