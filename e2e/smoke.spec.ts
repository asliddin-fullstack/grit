import { expect, test } from "./fixtures";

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
